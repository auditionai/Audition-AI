import type { Handler } from '@netlify/functions';
import { getAuthenticatedRequestErrorStatus, getServiceRoleClient, requireAuthenticatedUser } from './_supabase';
import { creditReferralCommissionForPayment } from './_referral-commission';
import {
  extractSePayPaidAmount,
  extractSePayProviderOrderId,
  findSePayBankTransactionForOrder,
  normalizeSePayOrderStatus,
  retrieveSePayOrder,
} from './_sepay';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

const settleFromBankTransaction = async (admin: any, tx: any, bankTransaction: any) => {
  const { data, error } = await admin.rpc('settle_payment_transaction_by_id', {
    p_transaction_id: tx.id,
    p_provider_status: 'PAID',
    p_provider_payload: {
      gateway: 'sepay',
      source: 'transaction_api',
      matched_at: new Date().toISOString(),
      bank_transaction: bankTransaction,
    },
  });

  if (error) throw error;
  const giftcodeApplyResult = await admin.rpc('mark_topup_giftcode_applied', {
    p_transaction_id: tx.id,
  });
  if (giftcodeApplyResult.error && !/function|schema|topup_gift_code/i.test(giftcodeApplyResult.error.message || '')) {
    throw giftcodeApplyResult.error;
  }
  await creditReferralCommissionForPayment(admin, tx.id).catch((err) => {
    console.warn('[sepay-sync-transaction] Referral commission credit warning:', err);
  });
  return data;
};

const isSettledPaid = (payload: any) => {
  const status = String(payload?.status || payload?.transaction?.status || payload?.payment_status || '').toLowerCase();
  return payload?.settled === true || ['paid', 'success', 'succeeded'].includes(status);
};

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const { user } = await requireAuthenticatedUser(event);
    const orderCodeText = String(event.queryStringParameters?.orderCode || '').trim();
    const orderCode = Number(orderCodeText);
    if (!orderCodeText) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Missing orderCode query param' }),
      };
    }

    const admin = getServiceRoleClient();
    const { data: existingTransaction, error: existingTransactionError } = await admin
      .from('payment_transactions')
      .select('id, user_id, payment_method, provider_payment_link_id, provider_payload, amount_vnd, created_at')
      .or(Number.isFinite(orderCode)
        ? `provider_order_code.eq.${orderCode},order_code.eq.${orderCodeText}`
        : `order_code.eq.${orderCodeText}`)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingTransactionError) {
      throw existingTransactionError;
    }

    if (!existingTransaction) {
      return {
        statusCode: 404,
        headers,
        body: JSON.stringify({ error: 'Transaction not found', orderCode: orderCodeText }),
      };
    }

    const { data: requesterProfile, error: requesterProfileError } = await admin
      .from('users')
      .select('is_admin')
      .eq('id', user.id)
      .maybeSingle();

    if (requesterProfileError) {
      throw requesterProfileError;
    }

    if (existingTransaction.user_id !== user.id && requesterProfile?.is_admin !== true) {
      return {
        statusCode: 403,
        headers,
        body: JSON.stringify({ error: 'Forbidden' }),
      };
    }

    const storedPayload =
      existingTransaction.provider_payload && typeof existingTransaction.provider_payload === 'object'
        ? existingTransaction.provider_payload as Record<string, unknown>
        : {};
    const [orderLookup, bankLookup] = await Promise.all([
      retrieveSePayOrder(orderCodeText),
      findSePayBankTransactionForOrder({
        orderCode: orderCodeText,
        amount: Number(existingTransaction.amount_vnd),
        createdAt: existingTransaction.created_at,
        references: [
          orderCodeText,
          String(storedPayload.sepay_order_description || ''),
          String(existingTransaction.provider_payment_link_id || '').replace(/^sepay:/i, ''),
        ],
        maxQueries: 3,
        allowUniqueAmountFallback: false,
        parallelQueries: true,
      }),
    ]);
    const providerOrderId = orderLookup.ok ? extractSePayProviderOrderId(orderLookup.payload) : '';
    if (orderLookup.ok) {
      const providerStatus = normalizeSePayOrderStatus(orderLookup.payload);
      const paidAmount = extractSePayPaidAmount(orderLookup.payload);
      if (providerStatus === 'PAID' && paidAmount != null && paidAmount !== Number(existingTransaction.amount_vnd)) {
        return {
          statusCode: 409,
          headers,
          body: JSON.stringify({
            error: 'Amount mismatch',
            orderCode: orderCodeText,
            expected: Number(existingTransaction.amount_vnd),
            received: paidAmount,
          }),
        };
      }

      if (providerStatus === 'PAID') {
        const { data, error } = Number.isFinite(orderCode)
          ? await admin.rpc('settle_payment_transaction_by_order_code', {
              p_provider_order_code: orderCode,
              p_provider_status: providerStatus,
              p_provider_payload: {
                gateway: 'sepay',
                source: 'order_detail_api',
                sepay_order_id: providerOrderId || null,
                ...orderLookup.payload,
              },
            })
          : await admin.rpc('settle_payment_transaction_by_id', {
              p_transaction_id: existingTransaction.id,
              p_provider_status: providerStatus,
              p_provider_payload: {
                gateway: 'sepay',
                source: 'order_detail_api',
                sepay_order_id: providerOrderId || null,
                ...orderLookup.payload,
              },
            });

        if (error) throw error;
        await creditReferralCommissionForPayment(admin, existingTransaction.id).catch((err) => {
          console.warn('[sepay-sync-transaction] Referral commission credit warning:', err);
        });
        const giftcodeApplyResult = await admin.rpc('mark_topup_giftcode_applied', {
          p_transaction_id: existingTransaction.id,
        });
        if (giftcodeApplyResult.error && !/function|schema|topup_gift_code/i.test(giftcodeApplyResult.error.message || '')) {
          throw giftcodeApplyResult.error;
        }
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            success: true,
            gateway: 'sepay',
            settled: isSettledPaid(data),
            source: 'order_detail_api',
            transaction: data,
          }),
        };
      }
    }

    if (!bankLookup.ok) {
      return {
        statusCode: bankLookup.status || 400,
        headers,
        body: JSON.stringify(bankLookup.payload || { error: 'Failed to retrieve SePay transactions' }),
      };
    }

    if (!bankLookup.transaction) {
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          success: true,
          gateway: 'sepay',
          settled: false,
          orderStatus: orderLookup.ok ? normalizeSePayOrderStatus(orderLookup.payload) : 'UNKNOWN',
          reason: 'No matching bank transaction yet',
        }),
      };
    }

    const data = await settleFromBankTransaction(admin, existingTransaction, bankLookup.transaction);
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        gateway: 'sepay',
        settled: isSettledPaid(data),
        source: 'transaction_api',
        transaction: data,
      }),
    };
  } catch (error: any) {
    console.error('[sepay-sync-transaction] Failed to sync transaction:', error);
    return {
      statusCode: getAuthenticatedRequestErrorStatus(error),
      headers,
      body: JSON.stringify({ error: error?.message || 'Internal Server Error' }),
    };
  }
};
