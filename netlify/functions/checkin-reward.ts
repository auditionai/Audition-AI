import type { Handler } from '@netlify/functions';
import { getServiceRoleClient, requireAuthenticatedUser } from './_supabase';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Audition-Device-Key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type RewardRepairWindow = {
  startAt: string;
  endAt?: string;
};

const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';
const DEFAULT_CHECKIN_STREAK_CONFIG = {
  dailyCheckinVcoin: 5,
  streakEnabled: true,
  requiredImagesPerDay: 2,
  requiredVideosPerDay: 1,
  requiredVcoinSpentPerDay: 20,
  milestones: [
    { days: 7, rewardVcoin: 35 },
    { days: 14, rewardVcoin: 70 },
    { days: 30, rewardVcoin: 150 },
    { days: 60, rewardVcoin: 300 },
    { days: 90, rewardVcoin: 450 },
    { days: 180, rewardVcoin: 900 },
  ],
};

const loadCheckinStreakConfig = async () => {
  try {
    const admin = getServiceRoleClient();
    const { data } = await admin
      .from('system_settings')
      .select('value')
      .eq('key', 'checkin_streak_config')
      .maybeSingle();
    const v = data?.value || {};
    const milestones = Array.isArray(v.milestones) && v.milestones.length > 0
      ? v.milestones
          .map((m: any) => ({
            days: Math.max(1, Math.floor(Number(m?.days || 7))),
            rewardVcoin: Math.max(1, Math.floor(Number(m?.rewardVcoin || 10))),
          }))
          .sort((a: any, b: any) => a.days - b.days)
      : DEFAULT_CHECKIN_STREAK_CONFIG.milestones;
    return {
      dailyCheckinVcoin: Math.max(1, Math.min(1000, Math.floor(Number(v.dailyCheckinVcoin ?? 5)))),
      streakEnabled: v.streakEnabled !== false,
      requiredImagesPerDay: Math.max(0, Math.min(50, Math.floor(Number(v.requiredImagesPerDay ?? 2)))),
      requiredVideosPerDay: Math.max(0, Math.min(50, Math.floor(Number(v.requiredVideosPerDay ?? 1)))),
      requiredVcoinSpentPerDay: Math.max(0, Math.min(100000, Math.floor(Number(v.requiredVcoinSpentPerDay ?? 20)))),
      milestones,
    };
  } catch {
    return DEFAULT_CHECKIN_STREAK_CONFIG;
  }
};

const addDaysVietnam = (dateStr: string, deltaDays: number) => {
  const dt = new Date(`${dateStr}T12:00:00+07:00`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const parts = getVietnamDateParts(dt);
  return `${parts.year}-${parts.month}-${parts.day}`;
};

const getVietnamDateParts = (date = new Date()) => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: VIETNAM_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const [year, month, day] = formatter.format(date).split('-');
  return { year, month, day };
};

const getVietnamTodayStr = () => {
  const { year, month, day } = getVietnamDateParts();
  return `${year}-${month}-${day}`;
};

const getDayBoundaryIso = (dateStr: string, boundary: 'start' | 'end') => {
  const suffix = boundary === 'start' ? 'T00:00:00+07:00' : 'T23:59:59.999+07:00';
  return new Date(`${dateStr}${suffix}`).toISOString();
};

const isDuplicateError = (error: any) =>
  error?.code === '23505' || /duplicate|already exists/i.test(String(error?.message || ''));

const ensureBrowserKeyCheckinAllowed = async (userId: string, browserKeyHash: string) => {
  if (!browserKeyHash) return;

  const admin = getServiceRoleClient();
  const { data, error } = await admin
    .from('user_browser_keys')
    .select('account_index, is_checkin_allowed')
    .eq('browser_key_hash', browserKeyHash)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    if (/user_browser_keys|schema|relation|table/i.test(error.message || '')) {
      return;
    }
    throw error;
  }

  if (data && (!data.is_checkin_allowed || Number(data.account_index || 0) > 3)) {
    throw new Error('CHECKIN_BROWSER_KEY_LIMIT');
  }
};

const hasRewardLog = async (
  userId: string,
  referenceType: string,
  referenceId: string,
  legacyDescription: string,
  window: RewardRepairWindow,
) => {
  const admin = getServiceRoleClient();

  const { data: byReference, error: refError } = await admin
    .from('vcoin_transactions')
    .select('id')
    .eq('user_id', userId)
    .eq('reference_type', referenceType)
    .eq('reference_id', referenceId)
    .limit(1);

  if (refError) {
    throw refError;
  }

  if ((byReference || []).length > 0) {
    return true;
  }

  let legacyQuery = admin
    .from('vcoin_transactions')
    .select('id')
    .eq('user_id', userId)
    .eq('type', 'reward')
    .eq('description', legacyDescription)
    .gte('created_at', window.startAt);

  if (window.endAt) {
    legacyQuery = legacyQuery.lt('created_at', window.endAt);
  }

  const { data: byLegacy, error: legacyError } = await legacyQuery.limit(1);
  if (legacyError) {
    throw legacyError;
  }

  return (byLegacy || []).length > 0;
};

const reconcileBalanceToLedger = async (userId: string) => {
  const admin = getServiceRoleClient();
  const pageSize = 1000;
  let from = 0;
  let ledgerBalance = 0;

  while (true) {
    const { data, error } = await admin
      .from('vcoin_transactions')
      .select('amount')
      .eq('user_id', userId)
      .range(from, from + pageSize - 1);

    if (error) {
      throw error;
    }

    const rows = data || [];
    ledgerBalance += rows.reduce((sum: number, row: any) => sum + Number(row?.amount || 0), 0);

    if (rows.length < pageSize) {
      break;
    }

    from += pageSize;
  }

  const { data: userRow, error: userError } = await admin
    .from('users')
    .select('vcoin_balance')
    .eq('id', userId)
    .maybeSingle();

  if (userError) {
    throw userError;
  }

  const currentBalance = Number(userRow?.vcoin_balance || 0);
  const delta = ledgerBalance - currentBalance;
  const repaired = delta > 0.0001;
  const effectiveBalance = repaired ? ledgerBalance : currentBalance;

  if (repaired) {
    const { error: updateError } = await admin
      .from('users')
      .update({
        vcoin_balance: ledgerBalance,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (updateError) {
      throw updateError;
    }
  }

  return {
    balance: effectiveBalance,
    repaired,
  };
};

const applyDailyRewardIfMissing = async ({
  userId,
  today,
  startAt,
  endAt,
  dailyReward,
}: {
  userId: string;
  today: string;
  startAt: string;
  endAt: string;
  dailyReward: number;
}) => {
  const admin = getServiceRoleClient();
  const referenceId = `${userId}:${today}`;
  const reason = 'Daily Checkin';
  const alreadyApplied = await hasRewardLog(
    userId,
    'daily_checkin_reward',
    referenceId,
    reason,
    { startAt, endAt },
  );

  if (alreadyApplied) {
    return false;
  }

  const { data, error } = await admin.rpc('apply_balance_transaction', {
    p_target_user_id: userId,
    p_amount: dailyReward,
    p_reason: reason,
    p_log_type: 'reward',
    p_reference_type: 'daily_checkin_reward',
    p_reference_id: referenceId,
    p_metadata: {
      reward_type: 'daily_checkin',
      check_in_date: today,
    },
  });

  if (error) {
    throw error;
  }

  return data !== false;
};

const handleDailyCheckin = async (userId: string, dailyReward: number) => {
  const admin = getServiceRoleClient();
  const today = getVietnamTodayStr();
  const startAt = getDayBoundaryIso(today, 'start');
  const endAt = getDayBoundaryIso(today, 'end');
  let checkinAlreadyExists = false;

  const { error: insertError } = await admin.from('daily_check_ins').insert({
    user_id: userId,
    check_in_date: today,
  });

  if (insertError) {
    if (isDuplicateError(insertError)) {
      checkinAlreadyExists = true;
    } else {
      throw insertError;
    }
  }

  const rewardApplied = await applyDailyRewardIfMissing({
    userId,
    today,
    startAt,
    endAt,
    dailyReward,
  });
  const reconcileResult = await reconcileBalanceToLedger(userId);

  if (checkinAlreadyExists && !rewardApplied && !reconcileResult.repaired) {
    return {
      success: false,
      reward: 0,
      balance: reconcileResult.balance,
      message: 'Bạn đã điểm danh hôm nay rồi!',
    };
  }

  return {
    success: true,
    reward: rewardApplied || reconcileResult.repaired ? dailyReward : 0,
    balance: reconcileResult.balance,
    message: checkinAlreadyExists
      ? 'Đã đồng bộ lại phần thưởng điểm danh hôm nay.'
      : undefined,
  };
};

const getStreakStateForUser = async (userId: string) => {
  const admin = getServiceRoleClient();
  const today = getVietnamTodayStr();
  const yesterday = addDaysVietnam(today, -1);
  const startAt = getDayBoundaryIso(today, 'start');
  const endAt = getDayBoundaryIso(today, 'end');

  const [{ data: todayJobs }, { data: todaySpendLogs }, { data: streakLogs }, { data: dailyCheckinRow }] = await Promise.all([
    admin
      .from('generated_images')
      .select('id, asset_type, status')
      .eq('user_id', userId)
      .gte('created_at', startAt)
      .lte('created_at', endAt)
      .eq('status', 'completed'),
    admin
      .from('vcoin_transactions')
      .select('amount, type, reference_type')
      .eq('user_id', userId)
      .gte('created_at', startAt)
      .lte('created_at', endAt)
      .in('type', ['usage', 'refund']),
    admin
      .from('vcoin_transactions')
      .select('reference_type, reference_id, metadata, created_at')
      .eq('user_id', userId)
      .in('reference_type', ['streak_checkin', 'streak_milestone'])
      .order('created_at', { ascending: false })
      .limit(200),
    admin
      .from('daily_check_ins')
      .select('id')
      .eq('user_id', userId)
      .eq('check_in_date', today)
      .maybeSingle(),
  ]);

  const todayImages = (todayJobs || []).filter((j: any) => (j.asset_type || 'image') !== 'video').length;
  const todayVideos = (todayJobs || []).filter((j: any) => j.asset_type === 'video').length;
  const rawUsedVcoin = (todaySpendLogs || []).reduce((sum: number, row: any) => {
    if (row.type === 'usage') {
      return sum + Math.abs(Number(row.amount || 0));
    }
    if (row.type === 'refund' && row.reference_type === 'generated_image_refund') {
      return sum - Math.max(0, Number(row.amount || 0));
    }
    return sum;
  }, 0);
  const todaySpentVcoin = Math.max(0, Math.round(rawUsedVcoin));

  const dateSet = new Set<string>();
  const claimedMilestones = new Set<number>();
  for (const row of streakLogs || []) {
    if (row.reference_type === 'streak_checkin') {
      const d = String(row.metadata?.streak_date || String(row.reference_id || '').split(':').pop() || '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) dateSet.add(d);
    } else if (row.reference_type === 'streak_milestone') {
      const md = Number(row.metadata?.milestone_days || 0);
      if (md > 0) claimedMilestones.add(md);
    }
  }

  const checkedStreakToday = dateSet.has(today);
  let streakDays = 0;
  let cursor = checkedStreakToday ? today : dateSet.has(yesterday) ? yesterday : '';
  while (cursor && dateSet.has(cursor)) {
    streakDays += 1;
    cursor = addDaysVietnam(cursor, -1);
  }

  const checkedDailyToday = Boolean(dailyCheckinRow);

  return {
    today,
    checkedDailyToday,
    todayImages,
    todayVideos,
    todaySpentVcoin,
    streakDays,
    checkedStreakToday,
    claimedMilestones: Array.from(claimedMilestones),
  };
};

const handleStreakCheckin = async (
  userId: string,
  config: Awaited<ReturnType<typeof loadCheckinStreakConfig>>,
) => {
  if (!config.streakEnabled) {
    return {
      success: false,
      streakDays: 0,
      milestoneReward: 0,
      message: 'Nhiệm vụ điểm danh tích lũy đang tạm tắt.',
    };
  }

  const state = await getStreakStateForUser(userId);
  if (state.checkedStreakToday) {
    return {
      success: false,
      streakDays: state.streakDays,
      milestoneReward: 0,
      message: 'Hôm nay bạn đã điểm danh tích lũy rồi!',
    };
  }

  const completedMissionsCount =
    (state.checkedDailyToday ? 1 : 0) +
    (state.todayImages >= config.requiredImagesPerDay ? 1 : 0) +
    (state.todayVideos >= config.requiredVideosPerDay ? 1 : 0) +
    (state.todaySpentVcoin >= config.requiredVcoinSpentPerDay ? 1 : 0);

  if (completedMissionsCount < 3) {
    return {
      success: false,
      streakDays: state.streakDays,
      milestoneReward: 0,
      message: `Cần hoàn thành ít nhất 3/4 nhiệm vụ hôm nay (hiện đạt ${completedMissionsCount}/4: điểm danh ${state.checkedDailyToday ? '1/1' : '0/1'}, ${state.todayImages}/${config.requiredImagesPerDay} ảnh, ${state.todayVideos}/${config.requiredVideosPerDay} video, ${state.todaySpentVcoin}/${config.requiredVcoinSpentPerDay} Vcoin).`,
    };
  }

  const admin = getServiceRoleClient();
  const nextStreakDays = state.streakDays + 1;
  const refId = `${userId}:${state.today}`;

  const { error: streakInsertError } = await admin.from('vcoin_transactions').insert({
    user_id: userId,
    amount: 0,
    type: 'reward',
    description: `Điểm danh nhiệm vụ tích lũy (Ngày ${nextStreakDays})`,
    reference_type: 'streak_checkin',
    reference_id: refId,
    metadata: {
      streak_date: state.today,
      streak_days: nextStreakDays,
    },
  });

  if (streakInsertError) {
    if (isDuplicateError(streakInsertError)) {
      return {
        success: false,
        streakDays: state.streakDays,
        milestoneReward: 0,
        message: 'Hôm nay bạn đã điểm danh tích lũy rồi!',
      };
    }
    throw streakInsertError;
  }

  let milestoneReward = 0;
  const hitMilestone = config.milestones.find((m: any) => m.days === nextStreakDays);
  if (hitMilestone && !state.claimedMilestones.includes(hitMilestone.days)) {
    const { data: applied, error: milestoneRpcError } = await admin.rpc('apply_balance_transaction', {
      p_target_user_id: userId,
      p_amount: hitMilestone.rewardVcoin,
      p_reason: `Thưởng mốc điểm danh tích lũy ${hitMilestone.days} ngày`,
      p_log_type: 'reward',
      p_reference_type: 'streak_milestone',
      p_reference_id: `${userId}:${state.today}:m${hitMilestone.days}`,
      p_metadata: {
        milestone_days: hitMilestone.days,
        streak_date: state.today,
      },
    });
    if (milestoneRpcError) {
      console.error('[checkin-reward] Streak milestone credit failed:', milestoneRpcError);
      throw milestoneRpcError;
    }
    if (applied !== false) {
      milestoneReward = hitMilestone.rewardVcoin;
    }
  }

  const reconcileResult = await reconcileBalanceToLedger(userId);
  return {
    success: true,
    streakDays: nextStreakDays,
    milestoneReward,
    balance: reconcileResult.balance,
    message:
      milestoneReward > 0
        ? `Chúc mừng! Đạt mốc ${nextStreakDays} ngày liên tiếp (+${milestoneReward} Vcoin)!`
        : `Điểm danh tích lũy ngày ${nextStreakDays} thành công!`,
  };
};

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers,
      body: '',
    };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method Not Allowed' }),
    };
  }

  try {
    const { user, browserKeyHash } = await requireAuthenticatedUser(event, {
      bindBrowserKey: true,
      checkAccountStatus: true,
    });
    const body = JSON.parse(event.body || '{}');
    const action = String(body?.action || 'daily');
    if (action === 'streak_status') {
      const [config, state] = await Promise.all([
        loadCheckinStreakConfig(),
        getStreakStateForUser(user.id),
      ]);
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ success: true, config, ...state }),
      };
    }

    const config = await loadCheckinStreakConfig();

    if (action === 'streak_checkin') {
      await ensureBrowserKeyCheckinAllowed(user.id, browserKeyHash);
      const result = await handleStreakCheckin(user.id, config);
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify(result),
      };
    }

    await ensureBrowserKeyCheckinAllowed(user.id, browserKeyHash);
    const result = await handleDailyCheckin(user.id, config.dailyCheckinVcoin);
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(result),
    };
  } catch (error: any) {
    console.error('[checkin-reward] failed:', error);
    if (error?.message === 'CHECKIN_BROWSER_KEY_LIMIT') {
      return {
        statusCode: 403,
        headers,
        body: JSON.stringify({
          success: false,
          message: 'Tài khoản này đã vượt giới hạn điểm danh trên trình duyệt/thiết bị này.',
        }),
      };
    }

    if (error?.message === 'AccountLocked') {
      return {
        statusCode: 403,
        headers,
        body: JSON.stringify({
          success: false,
          message: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
        }),
      };
    }

    return {
      statusCode: error?.message === 'Unauthorized' ? 401 : 500,
      headers,
      body: JSON.stringify({
        success: false,
        message: error?.message || 'Internal Server Error',
      }),
    };
  }
};
