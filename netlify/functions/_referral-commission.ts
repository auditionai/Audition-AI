import type { getServiceRoleClient } from './_supabase';
import { normalizeReferralConfig } from '../../shared/rewardsConfig';

type AdminClient = ReturnType<typeof getServiceRoleClient>;

export const creditSingleReferralCommission = async (
  admin: AdminClient,
  input: {
    referrerId: string;
    referredUserId: string;
    paymentId: string;
    orderCode?: string | null;
    amountVnd: number;
    vcoinReceived: number;
    commissionPercent: number;
  },
): Promise<boolean> => {
  const { referrerId, referredUserId, paymentId, orderCode, amountVnd, vcoinReceived, commissionPercent } = input;
  if (!referrerId || !referredUserId || referrerId === referredUserId || !paymentId) return false;
  if (commissionPercent <= 0) return false;

  const rewardVcoin = Math.floor((Number(vcoinReceived || 0) * commissionPercent) / 100);
  if (rewardVcoin <= 0) return false;

  const { data: existingReward } = await admin
    .from('referral_rewards')
    .select('id')
    .eq('referrer_id', referrerId)
    .eq('reward_type', 'commission')
    .eq('source_key', paymentId)
    .maybeSingle();

  if (existingReward?.id) {
    return false;
  }

  const { data: insertedReward, error: insErr } = await admin
    .from('referral_rewards')
    .insert({
      referrer_id: referrerId,
      referred_user_id: referredUserId,
      reward_type: 'commission',
      source_key: paymentId,
      amount_vnd: Number(amountVnd || 0),
      reward_vcoin: rewardVcoin,
      status: 'credited',
      note: `Hoa hồng ${commissionPercent}% từ đơn ${orderCode || paymentId.slice(0, 8)}`,
    })
    .select('id')
    .maybeSingle();

  if (insErr || !insertedReward?.id) {
    return false;
  }

  const { data: applied, error: rpcErr } = await admin.rpc('apply_balance_transaction', {
    p_target_user_id: referrerId,
    p_amount: rewardVcoin,
    p_reason: `Hoa hồng giới thiệu (${commissionPercent}%)`,
    p_log_type: 'bonus',
    p_reference_type: 'referral_commission',
    p_reference_id: `${referrerId}:${paymentId}`,
    p_metadata: {
      payment_id: paymentId,
      referred_user_id: referredUserId,
      commission_percent: commissionPercent,
      order_code: orderCode || null,
    },
  });

  if (rpcErr || applied !== true) {
    console.error('[referral-commission] Failed to credit referral commission:', rpcErr, {
      applied,
      referrerId,
      paymentId,
    });
    await admin.from('referral_rewards').delete().eq('id', insertedReward.id);
    return false;
  }

  return true;
};

export const creditReferralCommissionForPayment = async (
  admin: AdminClient,
  paymentTransactionId: string,
): Promise<boolean> => {
  const txId = String(paymentTransactionId || '').trim();
  if (!txId) return false;

  const [{ data: cfgRow }, { data: tx }] = await Promise.all([
    admin.from('system_settings').select('value').eq('key', 'referral_config').maybeSingle(),
    admin
      .from('payment_transactions')
      .select('id, user_id, order_code, amount_vnd, vcoin_received, status, paid_at, created_at')
      .eq('id', txId)
      .maybeSingle(),
  ]);

  const referralConfig = normalizeReferralConfig(cfgRow?.value);
  if (!referralConfig.enabled || referralConfig.commissionPercent <= 0) return false;
  if (!tx || String(tx.status || '').toLowerCase() !== 'paid') return false;

  const { data: buyer } = await admin
    .from('users')
    .select('id, referred_by, referred_at')
    .eq('id', tx.user_id)
    .maybeSingle();

  if (!buyer?.referred_by || buyer.referred_by === buyer.id) return false;

  if (buyer.referred_at) {
    const referredAtMs = Date.parse(String(buyer.referred_at));
    const txTimeMs = Date.parse(String(tx.paid_at || tx.created_at || ''));
    if (Number.isFinite(referredAtMs) && Number.isFinite(txTimeMs) && txTimeMs < referredAtMs) {
      return false;
    }
  }

  return creditSingleReferralCommission(admin, {
    referrerId: String(buyer.referred_by),
    referredUserId: String(buyer.id),
    paymentId: String(tx.id),
    orderCode: tx.order_code,
    amountVnd: Number(tx.amount_vnd || 0),
    vcoinReceived: Number(tx.vcoin_received || 0),
    commissionPercent: referralConfig.commissionPercent,
  });
};

export const syncPendingReferralCommissions = async (
  admin: AdminClient,
  referrerId: string,
  referredUsers: Array<{ id: string; referred_at?: string | null }>,
  commissionPercent: number,
  enabled: boolean,
) => {
  if (!enabled || commissionPercent <= 0 || referredUsers.length === 0) return;

  const referredAtByUserId = new Map<string, number>();
  const referredIds: string[] = [];
  for (const u of referredUsers) {
    const uid = String(u.id || '').trim();
    if (!uid) continue;
    referredIds.push(uid);
    if (u.referred_at) {
      const ms = Date.parse(String(u.referred_at));
      if (Number.isFinite(ms)) referredAtByUserId.set(uid, ms);
    }
  }
  if (referredIds.length === 0) return;

  const { data: paidTxs } = await admin
    .from('payment_transactions')
    .select('id, user_id, order_code, amount_vnd, vcoin_received, paid_at, created_at')
    .in('user_id', referredIds)
    .eq('status', 'paid')
    .order('created_at', { ascending: false })
    .limit(100);

  if (!paidTxs || paidTxs.length === 0) return;

  const { data: existingRewards } = await admin
    .from('referral_rewards')
    .select('source_key')
    .eq('referrer_id', referrerId)
    .eq('reward_type', 'commission');

  const creditedKeys = new Set((existingRewards || []).map((r: any) => String(r.source_key)));

  for (const tx of paidTxs) {
    const sourceKey = String(tx.id);
    if (creditedKeys.has(sourceKey)) continue;

    const referredAtMs = referredAtByUserId.get(String(tx.user_id));
    if (referredAtMs !== undefined) {
      const txTimeMs = Date.parse(String(tx.paid_at || tx.created_at || ''));
      if (Number.isFinite(txTimeMs) && txTimeMs < referredAtMs) {
        continue;
      }
    }

    const credited = await creditSingleReferralCommission(admin, {
      referrerId,
      referredUserId: String(tx.user_id),
      paymentId: sourceKey,
      orderCode: tx.order_code,
      amountVnd: Number(tx.amount_vnd || 0),
      vcoinReceived: Number(tx.vcoin_received || 0),
      commissionPercent,
    });
    if (credited) {
      creditedKeys.add(sourceKey);
    }
  }
};
