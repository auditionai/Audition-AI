import type { Handler } from '@netlify/functions';
import { createHash } from 'node:crypto';
import {
  getAuthenticatedRequestErrorStatus,
  getServiceRoleClient,
  requireAuthenticatedUser,
} from './_supabase';
import {
  normalizeReferralConfig,
  normalizeTopupMilestonesConfig,
} from '../../shared/rewardsConfig';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const makeReferralCode = (userId: string) =>
  createHash('md5').update(`${userId}:auditionai`).digest('hex').slice(0, 10);

const getCurrentMonthKey = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  return `${y}-${m}`;
};

const loadRewardsConfigs = async (admin: ReturnType<typeof getServiceRoleClient>) => {
  const { data } = await admin
    .from('system_settings')
    .select('key, value')
    .in('key', ['topup_milestones_config', 'referral_config']);

  const map = new Map<string, any>();
  for (const row of data || []) {
    map.set(String(row.key), row.value);
  }

  return {
    topupConfig: normalizeTopupMilestonesConfig(map.get('topup_milestones_config')),
    referralConfig: normalizeReferralConfig(map.get('referral_config')),
  };
};

const syncPendingReferralCommissions = async (
  admin: ReturnType<typeof getServiceRoleClient>,
  referrerId: string,
  referredIds: string[],
  commissionPercent: number,
  enabled: boolean,
) => {
  if (!enabled || commissionPercent <= 0 || referredIds.length === 0) return;

  const { data: paidTxs } = await admin
    .from('payment_transactions')
    .select('id, user_id, order_code, amount_vnd, vcoin_received')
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
    const rewardVcoin = Math.floor((Number(tx.vcoin_received || 0) * commissionPercent) / 100);
    if (rewardVcoin <= 0) continue;

    const { data: insertedReward, error: insErr } = await admin
      .from('referral_rewards')
      .insert({
        referrer_id: referrerId,
        referred_user_id: tx.user_id,
        reward_type: 'commission',
        source_key: sourceKey,
        amount_vnd: Number(tx.amount_vnd || 0),
        reward_vcoin: rewardVcoin,
        status: 'credited',
        note: `Hoa hồng ${commissionPercent}% từ đơn ${tx.order_code || sourceKey.slice(0, 8)}`,
      })
      .select('id')
      .maybeSingle();

    if (!insErr && insertedReward?.id) {
      const { data: applied, error: rpcErr } = await admin.rpc('apply_balance_transaction', {
        p_target_user_id: referrerId,
        p_amount: rewardVcoin,
        p_reason: `Hoa hồng giới thiệu (${commissionPercent}%)`,
        p_log_type: 'bonus',
        p_reference_type: 'referral_commission',
        p_reference_id: `${referrerId}:${sourceKey}`,
        p_metadata: {
          payment_id: sourceKey,
          referred_user_id: tx.user_id,
          commission_percent: commissionPercent,
          order_code: tx.order_code,
        },
      });
      if (rpcErr || applied !== true) {
        console.error('[rewards-action] Failed to credit referral commission:', rpcErr, { applied, referrerId, sourceKey });
        await admin.from('referral_rewards').delete().eq('id', insertedReward.id);
      }
    }
  }
};

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const { user } = await requireAuthenticatedUser(event);
    const admin = getServiceRoleClient();
    const body = event.body ? JSON.parse(event.body) : {};
    const action = String(body?.action || 'get_summary').trim();

    if (action === 'attach_referral') {
      const code = String(body?.referralCode || '').trim().toLowerCase();
      if (!code || code.length < 4) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: 'Mã giới thiệu không hợp lệ.' }) };
      }

      const { data: currentUser } = await admin
        .from('users')
        .select('id, referred_by')
        .eq('id', user.id)
        .maybeSingle();

      if (currentUser?.referred_by) {
        return { statusCode: 200, headers, body: JSON.stringify({ attached: false, reason: 'already_referred' }) };
      }

      const { data: referrer } = await admin
        .from('users')
        .select('id, referral_code')
        .eq('referral_code', code)
        .maybeSingle();

      if (!referrer || referrer.id === user.id) {
        return { statusCode: 200, headers, body: JSON.stringify({ attached: false, reason: 'invalid_or_self' }) };
      }

      const { data: updated } = await admin
        .from('users')
        .update({ referred_by: referrer.id, referred_at: new Date().toISOString() })
        .eq('id', user.id)
        .is('referred_by', null)
        .select('id, referred_by')
        .maybeSingle();

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ attached: Boolean(updated?.referred_by) }),
      };
    }

    const { topupConfig, referralConfig } = await loadRewardsConfigs(admin);

    if (action === 'claim_bookmark') {
      const rewardVcoin = referralConfig.bookmarkRewardVcoin;
      const nowIso = new Date().toISOString();
      const { data: claimedRow, error: claimErr } = await admin
        .from('users')
        .update({ bookmark_claimed_at: nowIso })
        .eq('id', user.id)
        .is('bookmark_claimed_at', null)
        .select('id, bookmark_claimed_at')
        .maybeSingle();

      if (claimErr) throw claimErr;
      if (!claimedRow) {
        return {
          statusCode: 409,
          headers,
          body: JSON.stringify({ error: 'Tài khoản này đã nhận thưởng Lưu Bookmark 1 lần duy nhất rồi.' }),
        };
      }

      const { data: applied, error: rpcErr } = await admin.rpc('apply_balance_transaction', {
        p_target_user_id: user.id,
        p_amount: rewardVcoin,
        p_reason: 'Thưởng Lưu Bookmark trình duyệt',
        p_log_type: 'bonus',
        p_reference_type: 'bookmark_reward',
        p_reference_id: user.id,
        p_metadata: { reward_vcoin: rewardVcoin, claimed_at: nowIso },
      });

      if (rpcErr || applied !== true) {
        console.error('[rewards-action] claim_bookmark RPC failed:', rpcErr, { applied, userId: user.id });
        await admin.from('users').update({ bookmark_claimed_at: null }).eq('id', user.id);
        return {
          statusCode: 500,
          headers,
          body: JSON.stringify({ error: rpcErr?.message || 'Không thể cộng Vcoin thưởng Bookmark. Vui lòng thử lại.' }),
        };
      }

      const { data: freshUser } = await admin.from('users').select('vcoin_balance').eq('id', user.id).maybeSingle();

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          success: true,
          rewardVcoin,
          newBalance: Number(freshUser?.vcoin_balance ?? 0),
          bookmarkClaimedAt: claimedRow.bookmark_claimed_at,
        }),
      };
    }

    if (action === 'claim_topup_milestone') {
      if (!topupConfig.enabled) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: 'Chức năng mốc nạp đang tạm đóng.' }) };
      }
      const milestoneKey = String(body?.milestoneKey || '').trim();
      const target = topupConfig.milestones.find((m) => m.key === milestoneKey);
      if (!target) {
        return { statusCode: 404, headers, body: JSON.stringify({ error: 'Không tìm thấy mốc nạp.' }) };
      }

      const { data: paidRows } = await admin
        .from('payment_transactions')
        .select('amount_vnd, paid_at, created_at')
        .eq('user_id', user.id)
        .eq('status', 'paid');

      const cutoffMs = target.periodDays > 0 ? Date.now() - target.periodDays * 86_400_000 : 0;
      const eligibleTotalVnd = (paidRows || []).reduce((acc: number, row: any) => {
        const ts = new Date(row.paid_at || row.created_at || 0).getTime();
        if (cutoffMs > 0 && ts < cutoffMs) return acc;
        return acc + Number(row.amount_vnd || 0);
      }, 0);

      if (eligibleTotalVnd < target.thresholdVnd) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Bạn chưa đủ tổng tiền nạp để nhận mốc thưởng này.' }),
        };
      }

      const periodKey = target.periodDays > 0 ? getCurrentMonthKey() : 'all';
      const { data: insertedClaim, error: insertErr } = await admin
        .from('topup_milestone_claims')
        .insert({
          user_id: user.id,
          milestone_key: target.key,
          threshold_vnd: target.thresholdVnd,
          reward_vcoin: target.rewardVcoin,
          period_key: periodKey,
        })
        .select('id')
        .maybeSingle();

      if (insertErr) {
        return {
          statusCode: 409,
          headers,
          body: JSON.stringify({ error: 'Bạn đã nhận thưởng mốc nạp này rồi.' }),
        };
      }

      const { data: applied, error: rpcErr } = await admin.rpc('apply_balance_transaction', {
        p_target_user_id: user.id,
        p_amount: target.rewardVcoin,
        p_reason: `Thưởng ${target.label}`,
        p_log_type: 'bonus',
        p_reference_type: 'topup_milestone_claim',
        p_reference_id: `${user.id}:${target.key}:${periodKey}`,
        p_metadata: {
          milestone_key: target.key,
          threshold_vnd: target.thresholdVnd,
          reward_vcoin: target.rewardVcoin,
          period_key: periodKey,
        },
      });

      if (rpcErr || applied !== true) {
        console.error('[rewards-action] claim_topup_milestone RPC failed:', rpcErr, {
          applied,
          userId: user.id,
          milestoneKey: target.key,
          periodKey,
        });
        if (insertedClaim?.id) {
          await admin.from('topup_milestone_claims').delete().eq('id', insertedClaim.id);
        } else {
          await admin
            .from('topup_milestone_claims')
            .delete()
            .eq('user_id', user.id)
            .eq('milestone_key', target.key)
            .eq('period_key', periodKey);
        }
        return {
          statusCode: 500,
          headers,
          body: JSON.stringify({ error: rpcErr?.message || 'Không thể cộng Vcoin mốc nạp. Vui lòng thử lại.' }),
        };
      }

      const { data: freshUser } = await admin.from('users').select('vcoin_balance').eq('id', user.id).maybeSingle();

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          success: true,
          milestoneKey: target.key,
          rewardVcoin: target.rewardVcoin,
          newBalance: Number(freshUser?.vcoin_balance ?? 0),
        }),
      };
    }

    if (action === 'claim_referral_milestone') {
      if (!referralConfig.enabled) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: 'Chức năng giới thiệu đang tạm đóng.' }) };
      }
      const milestoneKey = String(body?.milestoneKey || '').trim();
      const monthKey = getCurrentMonthKey();

      const { data: referredUsers } = await admin
        .from('users')
        .select('id, created_at')
        .eq('referred_by', user.id);

      const referredList = referredUsers || [];
      const referredIds = referredList.map((u: any) => String(u.id));

      let paidReferredCount = 0;
      if (referredIds.length > 0) {
        const { data: paidRows } = await admin
          .from('payment_transactions')
          .select('user_id')
          .in('user_id', referredIds)
          .eq('status', 'paid');
        paidReferredCount = new Set((paidRows || []).map((r: any) => String(r.user_id))).size;
      }

      if (milestoneKey === 'monthly_bonus') {
        const monthPrefix = `${monthKey}-`;
        const thisMonthCount = referredList.filter((u: any) =>
          String(u.created_at || '').startsWith(monthPrefix),
        ).length;
        if (thisMonthCount < referralConfig.monthlyTargetCount || referralConfig.monthlyBonusVcoin <= 0) {
          return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ error: `Bạn cần mời đủ ${referralConfig.monthlyTargetCount} bạn trong tháng này.` }),
          };
        }
        const { data: insertedMonthly, error: insErr } = await admin
          .from('referral_rewards')
          .insert({
            referrer_id: user.id,
            reward_type: 'monthly_bonus',
            source_key: `monthly:${monthKey}`,
            reward_vcoin: referralConfig.monthlyBonusVcoin,
            status: 'credited',
            note: `Thưởng mời đủ ${referralConfig.monthlyTargetCount} bạn tháng ${monthKey}`,
          })
          .select('id')
          .maybeSingle();
        if (insErr) {
          return { statusCode: 409, headers, body: JSON.stringify({ error: 'Bạn đã nhận thưởng tháng này rồi.' }) };
        }
        const { data: applied, error: rpcErr } = await admin.rpc('apply_balance_transaction', {
          p_target_user_id: user.id,
          p_amount: referralConfig.monthlyBonusVcoin,
          p_reason: `Thưởng giới thiệu tháng ${monthKey}`,
          p_log_type: 'bonus',
          p_reference_type: 'referral_monthly_bonus',
          p_reference_id: `${user.id}:monthly:${monthKey}`,
          p_metadata: { month: monthKey, reward_vcoin: referralConfig.monthlyBonusVcoin },
        });
        if (rpcErr || applied !== true) {
          console.error('[rewards-action] referral monthly_bonus RPC failed:', rpcErr, { applied, userId: user.id, monthKey });
          if (insertedMonthly?.id) {
            await admin.from('referral_rewards').delete().eq('id', insertedMonthly.id);
          }
          return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: rpcErr?.message || 'Không thể cộng Vcoin thưởng tháng. Vui lòng thử lại.' }),
          };
        }
        const { data: freshUser } = await admin.from('users').select('vcoin_balance').eq('id', user.id).maybeSingle();
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            success: true,
            rewardVcoin: referralConfig.monthlyBonusVcoin,
            newBalance: Number(freshUser?.vcoin_balance ?? 0),
          }),
        };
      }

      const target = referralConfig.milestones.find((m) => m.key === milestoneKey);
      if (!target) {
        return { statusCode: 404, headers, body: JSON.stringify({ error: 'Không tìm thấy mốc giới thiệu.' }) };
      }
      if (referredList.length < target.requiredInvites || paidReferredCount < target.requiredPaidInvites) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Bạn chưa đủ điều kiện nhận mốc thưởng giới thiệu này.' }),
        };
      }

      const { data: insertedRefMilestone, error: insErr } = await admin
        .from('referral_rewards')
        .insert({
          referrer_id: user.id,
          reward_type: 'milestone',
          source_key: target.key,
          reward_vcoin: target.rewardVcoin,
          status: 'credited',
          note: `Thưởng ${target.label}`,
        })
        .select('id')
        .maybeSingle();
      if (insErr) {
        return { statusCode: 409, headers, body: JSON.stringify({ error: 'Bạn đã nhận mốc giới thiệu này rồi.' }) };
      }

      const { data: applied, error: rpcErr } = await admin.rpc('apply_balance_transaction', {
        p_target_user_id: user.id,
        p_amount: target.rewardVcoin,
        p_reason: `Thưởng ${target.label}`,
        p_log_type: 'bonus',
        p_reference_type: 'referral_milestone',
        p_reference_id: `${user.id}:${target.key}`,
        p_metadata: { milestone_key: target.key, reward_vcoin: target.rewardVcoin },
      });

      if (rpcErr || applied !== true) {
        console.error('[rewards-action] referral_milestone RPC failed:', rpcErr, { applied, userId: user.id, milestoneKey: target.key });
        if (insertedRefMilestone?.id) {
          await admin.from('referral_rewards').delete().eq('id', insertedRefMilestone.id);
        }
        return {
          statusCode: 500,
          headers,
          body: JSON.stringify({ error: rpcErr?.message || 'Không thể cộng Vcoin mốc giới thiệu. Vui lòng thử lại.' }),
        };
      }

      const { data: freshUser } = await admin.from('users').select('vcoin_balance').eq('id', user.id).maybeSingle();

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          success: true,
          rewardVcoin: target.rewardVcoin,
          newBalance: Number(freshUser?.vcoin_balance ?? 0),
        }),
      };
    }

    // Default: action === 'get_summary'
    const { data: userRow } = await admin
      .from('users')
      .select('id, referral_code, referred_by, bookmark_claimed_at')
      .eq('id', user.id)
      .maybeSingle();

    let referralCode = String(userRow?.referral_code || '').trim();
    if (!referralCode) {
      referralCode = makeReferralCode(user.id);
      await admin.from('users').update({ referral_code: referralCode }).eq('id', user.id);
    }

    const [{ data: paymentRows }, { data: claimRows }, { data: referredUsers }] = await Promise.all([
      admin
        .from('payment_transactions')
        .select('id, order_code, package_id, amount_vnd, original_amount_vnd, discount_amount_vnd, topup_giftcode, vcoin_received, status, payment_method, paid_at, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('topup_milestone_claims')
        .select('milestone_key, period_key, reward_vcoin, created_at')
        .eq('user_id', user.id),
      admin
        .from('users')
        .select('id, display_name, email, created_at')
        .eq('referred_by', user.id)
        .order('created_at', { ascending: false }),
    ]);

    // Self-heal any previously claimed topup milestones whose Vcoin credit was missed due to legacy reference_id collision
    if (Array.isArray(claimRows) && claimRows.length > 0) {
      const { data: existingMilestoneTxs } = await admin
        .from('vcoin_transactions')
        .select('reference_id')
        .eq('user_id', user.id)
        .eq('reference_type', 'topup_milestone_claim');
      const creditedRefIds = new Set((existingMilestoneTxs || []).map((t: any) => String(t.reference_id || '')));

      for (const claim of claimRows) {
        const legacyRefId = `${claim.milestone_key}:${claim.period_key || 'all'}`;
        const scopedRefId = `${user.id}:${claim.milestone_key}:${claim.period_key || 'all'}`;
        const rewardVcoin = Number(claim.reward_vcoin || 0);
        if (rewardVcoin <= 0 || creditedRefIds.has(legacyRefId) || creditedRefIds.has(scopedRefId)) {
          continue;
        }
        const milestoneMeta = topupConfig.milestones.find((m) => m.key === claim.milestone_key);
        const { error: repairErr } = await admin.rpc('apply_balance_transaction', {
          p_target_user_id: user.id,
          p_amount: rewardVcoin,
          p_reason: `Thưởng ${milestoneMeta?.label || claim.milestone_key}`,
          p_log_type: 'bonus',
          p_reference_type: 'topup_milestone_claim',
          p_reference_id: scopedRefId,
          p_metadata: {
            milestone_key: claim.milestone_key,
            period_key: claim.period_key || 'all',
            reward_vcoin: rewardVcoin,
            repaired_missing_credit: true,
          },
        });
        if (repairErr) {
          console.error('[rewards-action] Failed to repair missing milestone credit:', repairErr, {
            userId: user.id,
            milestoneKey: claim.milestone_key,
          });
        } else {
          creditedRefIds.add(scopedRefId);
        }
      }
    }

    const referredList = referredUsers || [];
    const referredIds = referredList.map((u: any) => String(u.id));

    await syncPendingReferralCommissions(
      admin,
      user.id,
      referredIds,
      referralConfig.commissionPercent,
      referralConfig.enabled,
    );

    const { data: rewardRows } = await admin
      .from('referral_rewards')
      .select('id, referred_user_id, reward_type, source_key, amount_vnd, reward_vcoin, status, note, created_at')
      .eq('referrer_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100);

    const paidOrders = (paymentRows || []).filter((p: any) => p.status === 'paid');
    const totalPaidVnd = paidOrders.reduce((sum: number, p: any) => sum + Number(p.amount_vnd || 0), 0);
    const totalSavedVnd = paidOrders.reduce((sum: number, p: any) => {
      const explicitDiscount = Number(p.discount_amount_vnd || 0);
      if (explicitDiscount > 0) return sum + explicitDiscount;
      const orig = Number(p.original_amount_vnd || 0);
      const paid = Number(p.amount_vnd || 0);
      return orig > paid ? sum + (orig - paid) : sum;
    }, 0);

    const sortedPaidAsc = [...paidOrders].sort(
      (a: any, b: any) =>
        new Date(a.paid_at || a.created_at).getTime() - new Date(b.paid_at || b.created_at).getTime(),
    );
    const firstPaidAt = sortedPaidAsc[0]?.paid_at || sortedPaidAsc[0]?.created_at || null;
    const lastPaidAt = sortedPaidAsc[sortedPaidAsc.length - 1]?.paid_at || sortedPaidAsc[sortedPaidAsc.length - 1]?.created_at || null;

    const monthKey = getCurrentMonthKey();
    const monthPrefix = `${monthKey}-`;
    const thisMonthReferredCount = referredList.filter((u: any) =>
      String(u.created_at || '').startsWith(monthPrefix),
    ).length;

    const totalReferralVcoin = (rewardRows || [])
      .filter((r: any) => r.status === 'credited')
      .reduce((sum: number, r: any) => sum + Number(r.reward_vcoin || 0), 0);
    const thisMonthReferralVcoin = (rewardRows || [])
      .filter((r: any) => r.status === 'credited' && String(r.created_at || '').startsWith(monthPrefix))
      .reduce((sum: number, r: any) => sum + Number(r.reward_vcoin || 0), 0);

    const paidReferredSet = new Set(
      (rewardRows || [])
        .filter((r: any) => r.reward_type === 'commission' && r.referred_user_id)
        .map((r: any) => String(r.referred_user_id)),
    );

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        referralCode,
        bookmarkClaimedAt: userRow?.bookmark_claimed_at || null,
        topupConfig,
        referralConfig,
        topupStats: {
          totalPaidVnd,
          totalSavedVnd,
          paidCount: paidOrders.length,
          firstPaidAt,
          lastPaidAt,
        },
        topupClaims: claimRows || [],
        paymentHistory: paymentRows || [],
        referralStats: {
          totalReferredCount: referredList.length,
          paidReferredCount: paidReferredSet.size,
          thisMonthReferredCount,
          totalReferralVcoin,
          thisMonthReferralVcoin,
          monthKey,
          monthlyBonusClaimed: (rewardRows || []).some(
            (r: any) => r.reward_type === 'monthly_bonus' && r.source_key === `monthly:${monthKey}`,
          ),
        },
        referralRewards: rewardRows || [],
      }),
    };
  } catch (error: any) {
    const statusCode = getAuthenticatedRequestErrorStatus(error, 500);
    return {
      statusCode,
      headers,
      body: JSON.stringify({ error: error?.message || 'Rewards action failed' }),
    };
  }
};
