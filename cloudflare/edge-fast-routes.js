// Edge-native fast handlers for high-frequency user interactions
// Runs directly on Cloudflare Edge (VN/Singapore PoPs, 0ms cold start) talking straight to Supabase Singapore.

const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';
const NEW_USER_REFERRAL_WINDOW_MS = 24 * 60 * 60 * 1000;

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

const addDaysVietnam = (dateStr, deltaDays) => {
  const dt = new Date(`${dateStr}T12:00:00+07:00`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const parts = getVietnamDateParts(dt);
  return `${parts.year}-${parts.month}-${parts.day}`;
};

const getDayBoundaryIso = (dateStr, boundary) => {
  const suffix = boundary === 'start' ? 'T00:00:00+07:00' : 'T23:59:59.999+07:00';
  return new Date(`${dateStr}${suffix}`).toISOString();
};

const getCurrentMonthKey = () => {
  const { year, month } = getVietnamDateParts();
  return `${year}-${month}`;
};

const sha256Hex = async (value) => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

const normalizeCheckinStreakConfig = (raw) => {
  const v = raw && typeof raw === 'object' ? raw : {};
  const milestones =
    Array.isArray(v.milestones) && v.milestones.length > 0
      ? v.milestones
          .map((m) => ({
            days: Math.max(1, Math.floor(Number(m?.days || 7))),
            rewardVcoin: Math.max(1, Math.floor(Number(m?.rewardVcoin || 10))),
          }))
          .sort((a, b) => a.days - b.days)
      : DEFAULT_CHECKIN_STREAK_CONFIG.milestones;
  return {
    dailyCheckinVcoin: Math.max(1, Math.min(1000, Math.floor(Number(v.dailyCheckinVcoin ?? 5)))),
    streakEnabled: v.streakEnabled !== false,
    requiredImagesPerDay: Math.max(0, Math.min(50, Math.floor(Number(v.requiredImagesPerDay ?? 2)))),
    requiredVideosPerDay: Math.max(0, Math.min(50, Math.floor(Number(v.requiredVideosPerDay ?? 1)))),
    requiredVcoinSpentPerDay: Math.max(0, Math.min(100000, Math.floor(Number(v.requiredVcoinSpentPerDay ?? 20)))),
    milestones,
  };
};

const loadCheckinStreakConfigEdge = async (env, db) => {
  try {
    const res = await db(env, `system_settings?key=eq.checkin_streak_config&select=value&limit=1`);
    const rows = res.ok ? await res.json().catch(() => []) : [];
    return normalizeCheckinStreakConfig(rows?.[0]?.value);
  } catch {
    return DEFAULT_CHECKIN_STREAK_CONFIG;
  }
};

const ensureBrowserKeyAllowedEdge = async (env, db, userId, browserKeyHash) => {
  if (!browserKeyHash) return;
  const res = await db(
    env,
    `user_browser_keys?browser_key_hash=eq.${encodeURIComponent(browserKeyHash)}&user_id=eq.${encodeURIComponent(userId)}&select=account_index,is_checkin_allowed&limit=1`,
  );
  if (!res.ok) return;
  const rows = await res.json().catch(() => []);
  const row = rows?.[0];
  if (row && (!row.is_checkin_allowed || Number(row.account_index || 0) > 3)) {
    throw Object.assign(
      new Error('Thiết bị này đã đạt giới hạn 3 tài khoản điểm danh nhận thưởng.'),
      { status: 403 },
    );
  }
};

const getStreakStateEdge = async (env, db, userId) => {
  const today = getVietnamTodayStr();
  const yesterday = addDaysVietnam(today, -1);
  const startAt = getDayBoundaryIso(today, 'start');
  const endAt = getDayBoundaryIso(today, 'end');
  const uid = encodeURIComponent(userId);
  const startEnc = encodeURIComponent(startAt);
  const endEnc = encodeURIComponent(endAt);

  const [jobsRes, spendRes, streakRes, dailyRes] = await Promise.all([
    db(env, `generated_images?user_id=eq.${uid}&status=eq.completed&created_at=gte.${startEnc}&created_at=lte.${endEnc}&select=id,asset_type`),
    db(env, `vcoin_transactions?user_id=eq.${uid}&type=in.(usage,refund)&created_at=gte.${startEnc}&created_at=lte.${endEnc}&select=amount,type,reference_type`),
    db(env, `vcoin_transactions?user_id=eq.${uid}&reference_type=in.(streak_checkin,streak_milestone)&select=reference_type,reference_id,metadata,created_at&order=created_at.desc&limit=200`),
    db(env, `daily_check_ins?user_id=eq.${uid}&check_in_date=eq.${encodeURIComponent(today)}&select=id&limit=1`),
  ]);

  const [todayJobs, todaySpendLogs, streakLogs, dailyRows] = await Promise.all([
    jobsRes.ok ? jobsRes.json().catch(() => []) : [],
    spendRes.ok ? spendRes.json().catch(() => []) : [],
    streakRes.ok ? streakRes.json().catch(() => []) : [],
    dailyRes.ok ? dailyRes.json().catch(() => []) : [],
  ]);

  const todayImages = (todayJobs || []).filter((j) => (j.asset_type || 'image') !== 'video').length;
  const todayVideos = (todayJobs || []).filter((j) => j.asset_type === 'video').length;
  const rawUsedVcoin = (todaySpendLogs || []).reduce((sum, row) => {
    if (row.type === 'usage') return sum + Math.abs(Number(row.amount || 0));
    if (row.type === 'refund' && row.reference_type === 'generated_image_refund') {
      return sum - Math.max(0, Number(row.amount || 0));
    }
    return sum;
  }, 0);
  const todaySpentVcoin = Math.max(0, Math.round(rawUsedVcoin));

  const dateSet = new Set();
  const claimedMilestones = new Set();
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

  return {
    today,
    checkedDailyToday: Boolean(dailyRows?.[0]),
    todayImages,
    todayVideos,
    todaySpentVcoin,
    streakDays,
    checkedStreakToday,
    claimedMilestones: Array.from(claimedMilestones),
  };
};

export async function handleEdgeCheckinReward(request, env, { requireUser, db, rpc, json }) {
  const user = await requireUser(request, env);
  const body = await request.json().catch(() => ({}));
  const action = String(body?.action || 'daily_checkin').trim().toLowerCase();

  if (action === 'streak_status') {
    const [config, state] = await Promise.all([
      loadCheckinStreakConfigEdge(env, db),
      getStreakStateEdge(env, db, user.id),
    ]);
    return json({ success: true, config, ...state, source: 'cloudflare-edge' });
  }

  const rawDeviceKey = String(request.headers.get('x-audition-device-key') || '').trim();
  const browserKeyHash = rawDeviceKey ? await sha256Hex(rawDeviceKey) : '';
  const [config] = await Promise.all([
    loadCheckinStreakConfigEdge(env, db),
    ensureBrowserKeyAllowedEdge(env, db, user.id, browserKeyHash),
  ]);

  if (action === 'streak_checkin') {
    if (!config.streakEnabled) {
      return json({ success: false, streakDays: 0, milestoneReward: 0, message: 'Nhiệm vụ điểm danh tích lũy đang tạm tắt.' });
    }
    const state = await getStreakStateEdge(env, db, user.id);
    if (state.checkedStreakToday) {
      return json({ success: false, streakDays: state.streakDays, milestoneReward: 0, message: 'Hôm nay bạn đã điểm danh tích lũy rồi!' });
    }
    const completedMissionsCount =
      (state.checkedDailyToday ? 1 : 0) +
      (state.todayImages >= config.requiredImagesPerDay ? 1 : 0) +
      (state.todayVideos >= config.requiredVideosPerDay ? 1 : 0) +
      (state.todaySpentVcoin >= config.requiredVcoinSpentPerDay ? 1 : 0);

    if (completedMissionsCount < 3) {
      return json({
        success: false,
        streakDays: state.streakDays,
        milestoneReward: 0,
        message: `Cần hoàn thành ít nhất 3/4 nhiệm vụ hôm nay (hiện đạt ${completedMissionsCount}/4).`,
      });
    }

    const nextStreakDays = state.streakDays + 1;
    const refId = `${user.id}:${state.today}`;
    const insRes = await db(env, 'vcoin_transactions', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        user_id: user.id,
        amount: 0,
        type: 'reward',
        description: `Điểm danh nhiệm vụ tích lũy (Ngày ${nextStreakDays})`,
        reference_type: 'streak_checkin',
        reference_id: refId,
        metadata: { streak_date: state.today, streak_days: nextStreakDays },
      }),
    });

    if (!insRes.ok) {
      const errText = await insRes.text().catch(() => '');
      if (insRes.status === 409 || /23505|duplicate|already exists/i.test(errText)) {
        return json({ success: false, streakDays: state.streakDays, milestoneReward: 0, message: 'Hôm nay bạn đã điểm danh tích lũy rồi!' });
      }
      throw new Error(`Streak insert failed (${insRes.status}): ${errText}`);
    }

    let milestoneReward = 0;
    const hitMilestone = config.milestones.find((m) => m.days === nextStreakDays);
    if (hitMilestone && !state.claimedMilestones.includes(hitMilestone.days)) {
      const applied = await rpc(env, 'apply_balance_transaction', {
        p_target_user_id: user.id,
        p_amount: hitMilestone.rewardVcoin,
        p_reason: `Thưởng mốc điểm danh tích lũy ${hitMilestone.days} ngày`,
        p_log_type: 'reward',
        p_reference_type: 'streak_milestone',
        p_reference_id: `${user.id}:${state.today}:m${hitMilestone.days}`,
        p_metadata: { milestone_days: hitMilestone.days, streak_date: state.today },
      });
      if (applied !== false) milestoneReward = hitMilestone.rewardVcoin;
    }

    const balRes = await db(env, `users?id=eq.${encodeURIComponent(user.id)}&select=vcoin_balance&limit=1`);
    const balRows = balRes.ok ? await balRes.json().catch(() => []) : [];
    return json({
      success: true,
      streakDays: nextStreakDays,
      milestoneReward,
      balance: Number(balRows?.[0]?.vcoin_balance || 0),
      message:
        milestoneReward > 0
          ? `Chúc mừng! Đạt mốc ${nextStreakDays} ngày liên tiếp (+${milestoneReward} Vcoin)!`
          : `Điểm danh tích lũy ngày ${nextStreakDays} thành công!`,
      source: 'cloudflare-edge',
    });
  }

  // Default: daily_checkin
  const today = getVietnamTodayStr();
  let checkinAlreadyExists = false;
  const insDaily = await db(env, 'daily_check_ins', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ user_id: user.id, check_in_date: today }),
  });

  if (!insDaily.ok) {
    const errText = await insDaily.text().catch(() => '');
    if (insDaily.status === 409 || /23505|duplicate|already exists/i.test(errText)) {
      checkinAlreadyExists = true;
    } else {
      throw new Error(`Daily checkin insert failed (${insDaily.status}): ${errText}`);
    }
  }

  const refId = `${user.id}:${today}`;
  const existingLogRes = await db(
    env,
    `vcoin_transactions?user_id=eq.${encodeURIComponent(user.id)}&reference_type=eq.daily_checkin_reward&reference_id=eq.${encodeURIComponent(refId)}&select=id&limit=1`,
  );
  const existingLogs = existingLogRes.ok ? await existingLogRes.json().catch(() => []) : [];

  let rewardApplied = false;
  if (!existingLogs?.[0]) {
    const applied = await rpc(env, 'apply_balance_transaction', {
      p_target_user_id: user.id,
      p_amount: config.dailyCheckinVcoin,
      p_reason: 'Daily Checkin',
      p_log_type: 'reward',
      p_reference_type: 'daily_checkin_reward',
      p_reference_id: refId,
      p_metadata: { reward_type: 'daily_checkin', check_in_date: today },
    });
    rewardApplied = applied !== false;
  }

  const balRes = await db(env, `users?id=eq.${encodeURIComponent(user.id)}&select=vcoin_balance&limit=1`);
  const balRows = balRes.ok ? await balRes.json().catch(() => []) : [];
  const balance = Number(balRows?.[0]?.vcoin_balance || 0);

  if (checkinAlreadyExists && !rewardApplied) {
    return json({ success: false, reward: 0, balance, message: 'Bạn đã điểm danh hôm nay rồi!' });
  }
  return json({
    success: true,
    reward: rewardApplied ? config.dailyCheckinVcoin : 0,
    balance,
    source: 'cloudflare-edge',
  });
}

export async function handleEdgeCancelJob(request, env, { requireUser, db, rpc, json, text }) {
  const user = await requireUser(request, env);
  const body = await request.json().catch(() => ({}));
  const jobId = String(body?.jobId || '').trim();
  const action = String(body?.action || 'preview');
  if (!jobId || !['preview', 'cancel'].includes(action)) {
    return json({ error: 'INVALID_CANCEL_REQUEST' }, 400);
  }

  const uid = encodeURIComponent(user.id);
  const jid = encodeURIComponent(jobId);
  const [jobRes, danceRes] = await Promise.all([
    db(env, `generated_images?id=eq.${jid}&user_id=eq.${uid}&select=id,status,job_id,tool_id,cost_vcoin&limit=1`),
    db(env, `dance_video_jobs?id=eq.${jid}&user_id=eq.${uid}&select=status&limit=1`),
  ]);
  const [jobRows, danceRows] = await Promise.all([
    jobRes.ok ? jobRes.json().catch(() => []) : [],
    danceRes.ok ? danceRes.json().catch(() => []) : [],
  ]);

  const job = jobRows?.[0];
  if (!job) return json({ error: 'GENERATION_JOB_NOT_FOUND' }, 404);
  const danceOrder = danceRows?.[0];
  const cancellable = ['queued', 'processing'].includes(String(job.status || ''));
  if (!cancellable) return json({ error: 'Job này không còn có thể hủy.' }, 409);

  const refundEligible = job.status === 'queued' && (!danceOrder || danceOrder.status === 'pending');
  if (action === 'preview') {
    return json({
      cancellable,
      refundEligible,
      amount: refundEligible ? Number(job.cost_vcoin || 0) : 0,
      state: job.status,
      source: 'cloudflare-edge',
    });
  }

  const result = await rpc(env, 'cancel_user_generated_job', {
    p_user_id: user.id,
    p_generated_image_id: jobId,
  });

  let providerCancelRequested = false;
  const tstKey = text(env, 'TST_API_KEY');
  const providerJobId = String(result?.provider_job_id || '').trim();
  if (tstKey && providerJobId) {
    try {
      const cancelRes = await fetch(
        `https://api.tramsangtao.com/v1/jobs/${encodeURIComponent(providerJobId)}/cancel`,
        { method: 'POST', headers: { Authorization: `Bearer ${tstKey}` }, signal: AbortSignal.timeout(10000) },
      );
      providerCancelRequested = cancelRes.ok;
    } catch {
      providerCancelRequested = false;
    }
  }

  return json({ ...(result || {}), providerCancelRequested, source: 'cloudflare-edge' });
}

export async function handleEdgeRewardsFastAction(request, env, { requireUser, db, rpc, json, proxyToNetlify }) {
  const cloned = request.clone();
  const body = await cloned.json().catch(() => ({}));
  const action = String(body?.action || 'get_summary').trim();

  // Only handle fast atomic actions at Edge; delegate full referral commission reconciliation to Netlify fallback
  if (!['attach_referral', 'claim_bookmark'].includes(action)) {
    return proxyToNetlify(request, env);
  }

  const user = await requireUser(request, env);
  const uid = encodeURIComponent(user.id);

  if (action === 'attach_referral') {
    const code = String(body?.referralCode || '').trim().toLowerCase();
    if (!code || code.length < 4) return json({ error: 'Mã giới thiệu không hợp lệ.' }, 400);

    const [curRes, paidRes, refRes] = await Promise.all([
      db(env, `users?id=eq.${uid}&select=id,referred_by,created_at&limit=1`),
      db(env, `payment_transactions?user_id=eq.${uid}&status=eq.paid&select=id&limit=1`),
      db(env, `users?referral_code=eq.${encodeURIComponent(code)}&select=id,referral_code&limit=1`),
    ]);
    const [curRows, paidRows, refRows] = await Promise.all([
      curRes.ok ? curRes.json().catch(() => []) : [],
      paidRes.ok ? paidRes.json().catch(() => []) : [],
      refRes.ok ? refRes.json().catch(() => []) : [],
    ]);

    const currentUser = curRows?.[0];
    if (currentUser?.referred_by) return json({ attached: false, reason: 'already_referred' });
    const createdAtMs = Date.parse(String(currentUser?.created_at || ''));
    if (Number.isFinite(createdAtMs) && Date.now() - createdAtMs > NEW_USER_REFERRAL_WINDOW_MS) {
      return json({ attached: false, reason: 'existing_account_too_old' });
    }
    if (Array.isArray(paidRows) && paidRows.length > 0) {
      return json({ attached: false, reason: 'already_has_paid_orders' });
    }
    const referrer = refRows?.[0];
    if (!referrer || referrer.id === user.id) return json({ attached: false, reason: 'invalid_or_self' });

    const upd = await db(env, `users?id=eq.${uid}&referred_by=is.null&select=id,referred_by`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ referred_by: referrer.id, referred_at: new Date().toISOString() }),
    });
    const updated = upd.ok ? await upd.json().catch(() => []) : [];
    return json({ attached: Boolean(updated?.[0]?.referred_by), source: 'cloudflare-edge' });
  }

  // claim_bookmark
  const cfgRes = await db(env, `system_settings?key=eq.referral_config&select=value&limit=1`);
  const cfgRows = cfgRes.ok ? await cfgRes.json().catch(() => []) : [];
  const rewardVcoin = Math.max(1, Math.floor(Number(cfgRows?.[0]?.value?.bookmarkRewardVcoin ?? 10)));
  const nowIso = new Date().toISOString();

  const claimRes = await db(env, `users?id=eq.${uid}&bookmark_claimed_at=is.null&select=id,bookmark_claimed_at`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ bookmark_claimed_at: nowIso }),
  });
  const claimedRows = claimRes.ok ? await claimRes.json().catch(() => []) : [];
  if (!claimedRows?.[0]) {
    return json({ error: 'Tài khoản này đã nhận thưởng Lưu Bookmark 1 lần duy nhất rồi.' }, 409);
  }

  try {
    const applied = await rpc(env, 'apply_balance_transaction', {
      p_target_user_id: user.id,
      p_amount: rewardVcoin,
      p_reason: 'Thưởng Lưu Bookmark trình duyệt',
      p_log_type: 'bonus',
      p_reference_type: 'bookmark_reward',
      p_reference_id: user.id,
      p_metadata: { reward_vcoin: rewardVcoin, claimed_at: nowIso },
    });
    if (applied !== true) throw new Error('RPC returned false');
  } catch (err) {
    await db(env, `users?id=eq.${uid}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ bookmark_claimed_at: null }),
    }).catch(() => {});
    return json({ error: err?.message || 'Không thể cộng Vcoin thưởng Bookmark. Vui lòng thử lại.' }, 500);
  }

  const balRes = await db(env, `users?id=eq.${uid}&select=vcoin_balance&limit=1`);
  const balRows = balRes.ok ? await balRes.json().catch(() => []) : [];
  return json({
    success: true,
    rewardVcoin,
    newBalance: Number(balRows?.[0]?.vcoin_balance ?? 0),
    bookmarkClaimedAt: claimedRows[0].bookmark_claimed_at,
    source: 'cloudflare-edge',
  });
}

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildWelcomeEmailHtml = (displayName) => {
  const safeName = escapeHtml(displayName || 'bạn');
  return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Chào mừng đến với Audition AI</title>
  </head>
  <body style="margin:0;padding:0;background-color:#0b111c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0b111c;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#111a2b;border:1px solid #1e2d45;border-radius:22px;overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 22px;background:linear-gradient(135deg,#0c2b38 0%,#111a2b 70%);border-bottom:1px solid #1e2d45;">
                <table role="presentation" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="width:36px;height:36px;border-radius:10px;background:#0b111c;border:1px solid rgba(34,211,238,0.35);text-align:center;vertical-align:middle;font-size:18px;font-weight:800;color:#22d3ee;">A</td>
                    <td style="padding-left:10px;font-size:16px;font-weight:800;color:#ffffff;">Audition AI</td>
                  </tr>
                </table>
                <div style="margin-top:18px;display:inline-block;padding:5px 12px;border-radius:999px;background:rgba(34,211,238,0.14);border:1px solid rgba(34,211,238,0.35);color:#67e8f9;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">CHÀO MỪNG THÀNH VIÊN MỚI</div>
                <h1 style="margin:12px 0 6px;font-size:24px;line-height:1.25;color:#ffffff;font-weight:800;">Chào mừng ${safeName} gia nhập Audition AI!</h1>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#94a3b8;">Tài khoản của bạn đã sẵn sàng để tạo ảnh 3D, video AI và Motion Control chuẩn 4K cho nhân vật Audition.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0c1423;border:1px solid #1e2d45;border-radius:16px;">
                  <tr>
                    <td style="padding:18px 20px;font-size:13.5px;line-height:1.75;color:#cbd5e1;">
                      <div style="font-weight:800;color:#67e8f9;margin-bottom:8px;font-size:14px;">Khám phá ngay trong Studio:</div>
                      <div>✦ <strong style="color:#ffffff;">Tạo Ảnh AI 3D</strong> — Ảnh đơn, Couple, Squad 3–8 nhân vật với GPT Image 2.6 &amp; Nano Banana 3.</div>
                      <div>✦ <strong style="color:#ffffff;">Video &amp; Motion Control</strong> — MiniMax H3 Motion Control, Kling &amp; Seedance giữ nguyên nét nhân vật.</div>
                      <div>✦ <strong style="color:#ffffff;">Nhận Vcoin miễn phí</strong> — Điểm danh mỗi ngày, hoàn thành nhiệm vụ và mời bạn bè nhận hoa hồng 10%.</div>
                    </td>
                  </tr>
                </table>
                <div style="margin-top:26px;text-align:center;">
                  <a href="https://auditionai.io.vn/home" target="_blank" rel="noreferrer" style="display:inline-block;padding:14px 32px;border-radius:999px;background:linear-gradient(90deg,#0ea5ad,#22d3ee);color:#04212a;font-size:14px;font-weight:800;text-decoration:none;">Mở Audition AI Studio →</a>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px 24px;border-top:1px solid #1e2d45;font-size:12px;line-height:1.6;color:#64748b;text-align:center;">
                Cần hỗ trợ? Trả lời trực tiếp email này hoặc gửi về <a href="mailto:support@auditionai.io.vn" style="color:#38bdf8;text-decoration:none;font-weight:600;">support@auditionai.io.vn</a><br />
                © ${new Date().getFullYear()} Audition AI · auditionai.io.vn
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
};

export async function handleEdgeSendWelcomeEmail(request, env, { requireUser, json, text }) {
  const user = await requireUser(request, env);
  const resendApiKey = text(env, 'RESEND_API_KEY');
  if (!resendApiKey) {
    return json({ ok: false, skipped: true, reason: 'resend_not_configured', source: 'cloudflare-edge' });
  }

  const supabaseUrl = text(env, 'SUPABASE_URL').replace(/\/+$/, '');
  const serviceKey = text(env, 'SUPABASE_SERVICE_ROLE_KEY');
  const adminHeaders = {
    apikey: serviceKey,
    authorization: `Bearer ${serviceKey}`,
    'content-type': 'application/json',
  };

  const userResp = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, {
    method: 'GET',
    headers: adminHeaders,
  });
  if (!userResp.ok) return json({ error: 'User not found' }, 404);
  const authUser = await userResp.json().catch(() => null);
  const recipientEmail = String(authUser?.email || '').trim();
  if (!recipientEmail) return json({ ok: false, skipped: true, reason: 'missing_email' });

  const meta = (authUser?.user_metadata && typeof authUser.user_metadata === 'object') ? authUser.user_metadata : {};
  if (meta.welcome_email_sent_at) {
    return json({ ok: true, skipped: true, reason: 'already_sent', source: 'cloudflare-edge' });
  }

  const createdAtMs = authUser?.created_at ? new Date(authUser.created_at).getTime() : 0;
  if (createdAtMs > 0 && Date.now() - createdAtMs > 24 * 60 * 60 * 1000) {
    await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ user_metadata: { ...meta, welcome_email_sent_at: 'skipped_existing_account' } }),
    }).catch(() => {});
    return json({ ok: true, skipped: true, reason: 'existing_account', source: 'cloudflare-edge' });
  }

  const displayName =
    String(meta.full_name || meta.name || meta.display_name || '').trim() ||
    recipientEmail.split('@')[0];
  const fromAddress = text(env, 'WELCOME_EMAIL_FROM') || 'Audition AI <support@auditionai.io.vn>';

  const resendResp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${resendApiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: fromAddress,
      to: [recipientEmail],
      reply_to: 'support@auditionai.io.vn',
      subject: 'Chào mừng bạn đến với Audition AI Studio! ✨',
      html: buildWelcomeEmailHtml(displayName),
    }),
  });
  const resendData = await resendResp.json().catch(() => ({}));
  if (!resendResp.ok) {
    return json({ ok: false, error: resendData?.message || 'Resend send failed', source: 'cloudflare-edge' }, 502);
  }

  await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, {
    method: 'PUT',
    headers: adminHeaders,
    body: JSON.stringify({ user_metadata: { ...meta, welcome_email_sent_at: new Date().toISOString() } }),
  }).catch(() => {});

  return json({ ok: true, id: resendData?.id || null, source: 'cloudflare-edge' });
}

const SCRIPT_COST_VCOIN = 2;

const safeParseJsonBlock = (rawText) => {
  const cleaned = String(rawText || '').trim();
  if (!cleaned) return null;
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  } catch {
    return null;
  }
};

export async function handleEdgeAellmVideoScript(request, env, { requireUser, db, rpc, json, text }) {
  const user = await requireUser(request, env);
  const apiKey = text(env, 'AELLM_API_KEY');
  if (!apiKey) {
    return json(
      { error: 'Chức năng Kịch bản AI chưa được cấu hình khóa API trên máy chủ (AELLM_API_KEY).' },
      503,
    );
  }

  const body = await request.json().catch(() => ({}));
  const rawImages = Array.isArray(body?.referenceImages) ? body.referenceImages : [];
  const referenceImages = rawImages
    .filter((u) => typeof u === 'string' && (u.startsWith('https://') || u.startsWith('data:image/')))
    .slice(0, 4);

  if (referenceImages.length === 0) {
    return json(
      {
        error: 'Thiếu ảnh tham chiếu! Vui lòng tải lên ít nhất 1 ảnh nhân vật trước khi tạo kịch bản video AI.',
      },
      400,
    );
  }

  const durationSeconds = Math.max(3, Math.min(15, Math.round(Number(body?.durationSeconds || 10))));
  const sceneMode = body?.sceneMode === 'new_scene' ? 'new_scene' : 'animate_existing';
  const voiceLanguage = String(body?.voiceLanguage || 'none').trim();
  const style = String(body?.style || 'Cinematic điện ảnh').trim();
  const theme = String(body?.theme || 'Thời trang & Thần thái').trim();
  const sceneCount = Math.max(1, Math.min(5, Math.round(Number(body?.sceneCount || 3))));
  const cameraAngles = Array.isArray(body?.cameraAngles)
    ? body.cameraAngles.map((x) => String(x || '').trim()).filter(Boolean).slice(0, sceneCount)
    : [];
  const effects = Array.isArray(body?.effects)
    ? body.effects.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6)
    : [];
  const musicGenre = String(body?.musicGenre || 'Không chọn').trim();
  const userNotes = String(body?.userNotes || '').trim().slice(0, 1200);
  const previousScriptSummary = String(body?.previousScriptSummary || '').trim().slice(0, 800);
  const variationSeed = String(body?.variationSeed || '').trim().slice(0, 64);

  // 1. Verify balance before charging
  const uid = encodeURIComponent(user.id);
  const balRes = await db(env, `users?id=eq.${uid}&select=vcoin_balance&limit=1`);
  const balRows = balRes.ok ? await balRes.json().catch(() => []) : [];
  const currentBalance = Number(balRows?.[0]?.vcoin_balance ?? 0);
  if (currentBalance < SCRIPT_COST_VCOIN) {
    return json(
      {
        error: `Số dư không đủ (${currentBalance} VC). Viết kịch bản AI cần ${SCRIPT_COST_VCOIN} Vcoin.`,
        code: 'INSUFFICIENT_VCOIN',
        required: SCRIPT_COST_VCOIN,
        balance: currentBalance,
      },
      402,
    );
  }

  // 2. Atomically charge 2 Vcoin with clear transaction log
  const requestId = crypto.randomUUID();
  let charged = false;
  try {
    const applied = await rpc(env, 'apply_balance_transaction', {
      p_target_user_id: user.id,
      p_amount: -SCRIPT_COST_VCOIN,
      p_reason: `Viết kịch bản video AI (${durationSeconds}s · ${sceneCount} cảnh)`,
      p_log_type: 'usage',
      p_reference_type: 'ai_video_script',
      p_reference_id: requestId,
      p_metadata: {
        cost_vcoin: SCRIPT_COST_VCOIN,
        duration_seconds: durationSeconds,
        scene_mode: sceneMode,
        scene_count: sceneCount,
        voice_language: voiceLanguage,
        style,
        theme,
      },
    });
    if (applied !== true) {
      throw new Error('Không thể trừ Vcoin. Vui lòng thử lại.');
    }
    charged = true;
  } catch (chargeErr) {
    return json({ error: chargeErr?.message || 'Số dư Vcoin không đủ hoặc lỗi giao dịch.' }, 400);
  }

  const refundOnFailure = async (reason) => {
    if (!charged) return;
    charged = false;
    await rpc(env, 'apply_balance_transaction', {
      p_target_user_id: user.id,
      p_amount: SCRIPT_COST_VCOIN,
      p_reason: `Hoàn ${SCRIPT_COST_VCOIN} Vcoin do lỗi viết kịch bản video AI`,
      p_log_type: 'refund',
      p_reference_type: 'ai_video_script_refund',
      p_reference_id: requestId,
      p_metadata: { original_request_id: requestId, reason: String(reason || '').slice(0, 180) },
    }).catch(() => {});
  };

  try {
    const voiceRule =
      voiceLanguage === 'none'
        ? 'KHÔNG có lời thoại / voice (để trường "dialogue" là chuỗi rỗng "").'
        : `Có lời thoại ngắn gọn, tự nhiên bằng ngôn ngữ: ${voiceLanguage} (khớp thời lượng từng cảnh, không quá dài).`;

    const sceneModeRule =
      sceneMode === 'animate_existing'
        ? 'CHẾ ĐỘ BỐI CẢNH: GIỮ NGUYÊN 100% bối cảnh, ánh sáng, không gian và đạo cụ có sẵn trong ảnh tham chiếu; chỉ tạo chuyển động, biểu cảm, góc máy và hiệu ứng mượt mà cho nhân vật ngay tại bối cảnh đó.'
        : 'CHẾ ĐỘ BỐI CẢNH: GIỮ NGUYÊN 100% nhận diện nhân vật trong ảnh tham chiếu (chất liệu 3D/đồ họa gốc, giới tính, khuôn mặt, tóc, trang phục, phụ kiện), nhưng đưa nhân vật vào BỐI CẢNH MỚI hoàn toàn phù hợp với phong cách và chủ đề người dùng chọn.';

    const systemPrompt = [
      'Bạn là đạo diễn kịch bản video AI chuyên nghiệp cho cộng đồng Audition 3D.',
      'NHIỆM VỤ BẮT BUỘC:',
      '1. Nếu có ảnh tham chiếu đính kèm, PHẢI quan sát thật kỹ từng chi tiết trong ảnh: chất liệu đồ họa (nhân vật 3D game cách điệu hay ảnh thật — tuyệt đối giữ nguyên chất liệu 3D game, không biến thành người thật), giới tính, khuôn mặt, biểu cảm, kiểu tóc, quần áo, trang phục, phụ kiện, màu sắc và không khí bối cảnh hiện có.',
      '2. Kết hợp chính xác dữ liệu nhìn thấy từ ảnh với toàn bộ tùy chọn của người dùng để viết kịch bản video ngắn gọn, súc tích, giàu hình ảnh, KHÔNG dài dòng lan man.',
      '3. Chia kịch bản thành ĐÚNG số cảnh yêu cầu, mốc thời gian liên tiếp từ 0s đến đúng tổng thời lượng video (ví dụ: "0s - 5s", "5s - 10s", "10s - 15s").',
      '4. Toàn bộ nội dung hiển thị cho người dùng viết bằng TIẾNG VIỆT tự nhiên, dễ đọc, rõ ràng từng mục.',
      '5. Trả về DUY NHẤT một JSON hợp lệ (không kèm giải thích ngoài JSON) theo đúng cấu trúc:',
      '{',
      '  "title": "Tiêu đề kịch bản ngắn gọn (tối đa 10 từ)",',
      '  "characterAnalysis": {',
      '    "subject": "Tóm tắt ngắn gọn nhân vật nhận diện từ ảnh (chất liệu 3D, giới tính, tóc, trang phục, phụ kiện)",',
      '    "atmosphere": "Không khí, màu sắc và bối cảnh áp dụng"',
      '  },',
      '  "musicSuggestion": "Gợi ý nhịp điệu & nhạc nền 1 câu ngắn",',
      '  "scenes": [',
      '    {',
      '      "index": 1,',
      '      "timeRange": "0s - 5s",',
      '      "setting": "Bối cảnh & ánh sáng (1 câu gọn)",',
      '      "action": "Chuyển động & hành động nhân vật (1-2 câu gọn)",',
      '      "emotion": "Biểu cảm khuôn mặt & thần thái",',
      '      "camera": "Góc máy, bố cục & chuyển động camera",',
      '      "effects": "Hiệu ứng hình ảnh, ánh sáng, chuyển cảnh",',
      '      "dialogue": "Lời thoại nếu có, hoặc chuỗi rỗng nếu không có voice"',
      '    }',
      '  ],',
      '  "videoPrompt": "Prompt hoàn chỉnh bằng tiếng Việt súc tích (tối đa 900 ký tự), gom đầy đủ mốc giây, hành động, góc máy, hiệu ứng và giữ nguyên nhân vật 3D tham chiếu để dán thẳng vào tạo video AI."',
      '}',
    ].join('\n');

    const userTextParts = [
      `THÔNG SỐ KỊCH BẢN VIDEO AI:`,
      `- Tổng thời lượng: ${durationSeconds} giây`,
      `- Số cảnh quay: ${sceneCount} cảnh`,
      `- ${sceneModeRule}`,
      `- Phong cách hình ảnh: ${style}`,
      `- Chủ đề chính: ${theme}`,
      `- Góc máy theo từng cảnh (mỗi cảnh dùng 1 góc máy riêng biệt, không lặp lại góc máy giữa các cảnh): ${
        cameraAngles.length
          ? cameraAngles.map((ang, i) => `Cảnh ${i + 1}: ${ang}`).join(' | ') +
            (cameraAngles.length < sceneCount ? ` (các cảnh còn lại tự chọn góc máy khác biệt, không trùng)` : '')
          : 'Mỗi cảnh 1 góc máy khác nhau, chuyển đổi tự nhiên theo cảm xúc'
      }`,
      `- Hiệu ứng mong muốn: ${effects.length ? effects.join(', ') : 'Ánh sáng điện ảnh tự nhiên, mượt mà'}`,
      `- Thể loại nhạc nền: ${musicGenre}`,
      `- Voice / Lời thoại: ${voiceRule}`,
      userNotes ? `- Chú thích thêm từ người dùng: ${userNotes}` : '',
      previousScriptSummary
        ? `- YÊU CẦU TẠO LẠI KHÁC BIỆT (Mã biến thể ${variationSeed || Date.now()}): Kịch bản trước đây đã có nội dung: "${previousScriptSummary}". HÃY VIẾT MỘT KỊCH BẢN HOÀN TOÀN MỚI về diễn biến, nhịp chuyển động, góc máy và cách dàn dựng — KHÔNG lặp lại ý tưởng cũ.`
        : '',
      referenceImages.length > 0
        ? `- Đính kèm ${referenceImages.length} ảnh tham chiếu bên dưới. Hãy phân tích chính xác nhân vật và bối cảnh từ ảnh này trước khi viết.`
        : '- Không có ảnh tham chiếu đính kèm. Hãy bám sát mô tả và tùy chọn ở trên.',
    ]
      .filter(Boolean)
      .join('\n');

    const userContent = referenceImages.length > 0
      ? [
          { type: 'text', text: userTextParts },
          ...referenceImages.map((url) => ({ type: 'image_url', image_url: { url } })),
        ]
      : userTextParts;

    const aellmBase = (text(env, 'AELLM_API_BASE_URL') || 'https://api.aellm.store').replace(/\/+$/, '');
    const aellmResp = await fetch(`${aellmBase}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-6-luna',
        temperature: previousScriptSummary ? 0.92 : 0.75,
        max_tokens: 1600,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
      }),
      signal: AbortSignal.timeout(300000),
    });

    const aellmData = await aellmResp.json().catch(() => ({}));
    if (!aellmResp.ok) {
      const msg = aellmData?.error?.message || aellmData?.message || `AI script API error (${aellmResp.status})`;
      await refundOnFailure(msg);
      return json({ error: `Không thể tạo kịch bản lúc này (${aellmResp.status}). Đã hoàn lại ${SCRIPT_COST_VCOIN} Vcoin.` }, 502);
    }

    const rawContent = String(aellmData?.choices?.[0]?.message?.content || '').trim();
    const parsed = safeParseJsonBlock(rawContent);
    if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
      await refundOnFailure('invalid_json_output');
      return json({ error: `Phản hồi kịch bản chưa hợp lệ. Đã hoàn lại ${SCRIPT_COST_VCOIN} Vcoin, vui lòng thử lại.` }, 502);
    }

    const scenes = parsed.scenes.slice(0, 6).map((sc, idx) => ({
      index: Number(sc?.index) || idx + 1,
      timeRange: String(sc?.timeRange || `${Math.floor((idx * durationSeconds) / parsed.scenes.length)}s - ${Math.floor(((idx + 1) * durationSeconds) / parsed.scenes.length)}s`).trim(),
      setting: String(sc?.setting || '').trim(),
      action: String(sc?.action || '').trim(),
      emotion: String(sc?.emotion || '').trim(),
      camera: String(sc?.camera || '').trim(),
      effects: String(sc?.effects || '').trim(),
      dialogue: voiceLanguage === 'none' ? '' : String(sc?.dialogue || '').trim(),
    }));

    const newBalRes = await db(env, `users?id=eq.${uid}&select=vcoin_balance&limit=1`);
    const newBalRows = newBalRes.ok ? await newBalRes.json().catch(() => []) : [];
    const newBalance = Number(newBalRows?.[0]?.vcoin_balance ?? Math.max(0, currentBalance - SCRIPT_COST_VCOIN));

    return json({
      success: true,
      requestId,
      costVcoin: SCRIPT_COST_VCOIN,
      newBalance,
      script: {
        title: String(parsed.title || 'Kịch bản Video AI').trim(),
        characterAnalysis: {
          subject: String(parsed.characterAnalysis?.subject || '').trim(),
          atmosphere: String(parsed.characterAnalysis?.atmosphere || '').trim(),
        },
        musicSuggestion: String(parsed.musicSuggestion || '').trim(),
        scenes,
        videoPrompt: String(parsed.videoPrompt || '').trim(),
      },
      source: 'cloudflare-edge',
    });
  } catch (err) {
    await refundOnFailure(err?.message || 'unexpected_error');
    return json(
      { error: `Quá trình viết kịch bản bị gián đoạn. Đã hoàn lại ${SCRIPT_COST_VCOIN} Vcoin.` },
      502,
    );
  }
}
