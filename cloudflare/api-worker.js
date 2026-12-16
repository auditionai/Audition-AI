// Public API edge for the lanes that used to depend on Netlify Functions.
// Bind this Worker to /api/* on the production hostname.
import {
  handleEdgeAellmVideoScript,
  handleEdgeCancelJob,
  handleEdgeCheckinReward,
  handleEdgeRewardsFastAction,
  handleEdgeSendWelcomeEmail,
} from './edge-fast-routes.js';
const json = (value, status = 200, extra = {}) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
const allowedOrigins = new Set(['https://auditionai.io.vn', 'https://develop--audition-ai.netlify.app', 'http://localhost:5173', 'http://localhost:8888']);
const isAllowedOrigin = (origin) => allowedOrigins.has(origin) || /^https:\/\/[a-z0-9-]+--audition-ai\.netlify\.app$/i.test(origin);
const withCors = (response, request) => { const headers = new Headers(response.headers); const origin = request?.headers.get('origin') || ''; if (isAllowedOrigin(origin)) { headers.set('access-control-allow-origin', origin); headers.set('vary', 'Origin'); } headers.set('access-control-allow-headers', 'authorization, content-type, x-audition-device-key, x-secret-key, x-cron-secret'); headers.set('access-control-allow-methods', 'GET, POST, PUT, OPTIONS'); return new Response(response.body, { status: response.status, headers }); };
const text = (env, key) => String(env[key] || '').trim();
const serviceHeaders = (env, extra = {}) => ({ apikey: text(env, 'SUPABASE_SERVICE_ROLE_KEY'), authorization: `Bearer ${text(env, 'SUPABASE_SERVICE_ROLE_KEY')}`, 'content-type': 'application/json', ...extra });
const db = (env, path, init = {}) => fetch(`${text(env, 'SUPABASE_URL')}/rest/v1/${path}`, { ...init, headers: serviceHeaders(env, init.headers || {}) });
const rpc = async (env, name, body) => { const response = await fetch(`${text(env, 'SUPABASE_URL')}/rest/v1/rpc/${name}`, { method: 'POST', headers: serviceHeaders(env), body: JSON.stringify(body) }); if (!response.ok) throw new Error(`Supabase RPC ${name} failed (${response.status}): ${await response.text()}`); return response.json().catch(() => null); };
const timingSafeEqual = async (left, right) => { const a = new TextEncoder().encode(left); const b = new TextEncoder().encode(right); if (a.byteLength !== b.byteLength) return false; const key = await crypto.subtle.importKey('raw', a, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); const one = await crypto.subtle.sign('HMAC', key, a); const two = await crypto.subtle.sign('HMAC', key, b); return crypto.subtle.timingSafeEqual ? crypto.subtle.timingSafeEqual(one, two) : one.byteLength === two.byteLength && new Uint8Array(one).every((value, index) => value === new Uint8Array(two)[index]); };
const base64Url = (value) => btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64Url = (value) => atob(String(value || '').replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(String(value || '').length / 4) * 4, '='));
const signUploadToken = async (env, payload) => { const secret = text(env, 'UPLOAD_TOKEN_SECRET'); if (!secret) throw new Error('UPLOAD_TOKEN_SECRET is not configured'); const encoded = base64Url(JSON.stringify(payload)); const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded))); return `${encoded}.${base64Url(String.fromCharCode(...signature))}`; };
const verifyUploadToken = async (env, token) => { const [encoded, signature] = String(token || '').split('.'); if (!encoded || !signature) throw Object.assign(new Error('Invalid upload token'), { status: 401 }); const expected = await signUploadToken(env, JSON.parse(fromBase64Url(encoded))); const valid = await timingSafeEqual(expected, `${encoded}.${signature}`); if (!valid) throw Object.assign(new Error('Invalid upload token'), { status: 401 }); const payload = JSON.parse(fromBase64Url(encoded)); if (!payload?.id || !payload?.userId || !payload?.key || !payload?.contentType || !Number.isFinite(payload?.exp) || payload.exp <= Date.now()) throw Object.assign(new Error('Upload token expired'), { status: 401 }); return payload; };

const requireUser = async (request, env, admin = false) => {
  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) throw Object.assign(new Error('Unauthorized'), { status: 401 });
  const response = await fetch(`${text(env, 'SUPABASE_URL')}/auth/v1/user`, { headers: { apikey: text(env, 'SUPABASE_ANON_KEY'), authorization } });
  const user = await response.json().catch(() => null);
  if (!response.ok || !user?.id) throw Object.assign(new Error('Unauthorized'), { status: 401 });
  if (admin) {
    const profile = await db(env, `users?id=eq.${encodeURIComponent(user.id)}&select=is_admin,account_status`).then((r) => r.json());
    if (profile?.[0]?.account_status === 'locked') throw Object.assign(new Error('AccountLocked'), { status: 403 });
    if (profile?.[0]?.is_admin !== true) throw Object.assign(new Error('Forbidden'), { status: 403 });
  }
  return user;
};
const requiredSecret = async (request, env, name, header) => {
  const expected = text(env, name); const actual = request.headers.get(header) || '';
  if (!expected || !(await timingSafeEqual(expected, actual))) throw Object.assign(new Error('Unauthorized'), { status: 401 });
};
const cleanSegment = (value) => String(value || '').normalize('NFKD').replace(/[^\w./-]+/g, '-').replace(/\.{2,}/g, '.').replace(/^[/.-]+|[/.-]+$/g, '').slice(0, 180);
const extensionFor = (type) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/webm': 'webm' })[String(type).split(';', 1)[0].toLowerCase()] || 'bin';
const repairAndAssertCompleteUploadedImage = (source, type) => { let bytes = source; const has = (...values) => values.every((value, index) => bytes[index] === value); const endsWith = (...values) => values.every((value, index) => bytes[bytes.length - values.length + index] === value); if (type === 'image/jpeg' && bytes.length > 2 && has(0xff, 0xd8) && !endsWith(0xff, 0xd9)) { const repaired = new Uint8Array(bytes.length + 2); repaired.set(bytes); repaired[bytes.length] = 0xff; repaired[bytes.length + 1] = 0xd9; bytes = repaired; } let valid = bytes.length > 0; if (type === 'image/jpeg') valid = valid && has(0xff, 0xd8) && endsWith(0xff, 0xd9); if (type === 'image/png') valid = valid && has(0x89, 0x50, 0x4e, 0x47) && endsWith(0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82); if (type === 'image/gif') valid = valid && (has(0x47, 0x49, 0x46, 0x38, 0x37, 0x61) || has(0x47, 0x49, 0x46, 0x38, 0x39, 0x61)) && endsWith(0x3b); if (type === 'image/webp') valid = valid && has(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50; if (!valid) throw Object.assign(new Error('Uploaded image is truncated or corrupt. Please re-upload the original file.'), { status: 422 }); return bytes; };
const r2KeyFromUrl = (env, value) => { const base = text(env, 'R2_PUBLIC_URL').replace(/\/+$/, ''); const asset = String(value || ''); return base && asset.startsWith(`${base}/`) ? decodeURIComponent(asset.slice(base.length + 1)) : ''; };
const isVideoR2Key = (key) => /\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(key) || /(^|\/)videos?(\/|$)/i.test(key);
const isProtectedR2Key = (key) => /(^|\/)(dance-templates|dance-orders|results|seasonal-audio|video-guides|publish(?:ed|lish)?)(\/|$)/i.test(key);
const isCleanupInputPrefix = (prefix) => /^(?:users\/[\w-]+\/)?inputs(?:\/|$)/i.test(prefix);
const isCleanupEligibleR2Key = (key) => isCleanupInputPrefix(key) && !isVideoR2Key(key) && !isProtectedR2Key(key);
const safeUrl = (value) => { const url = new URL(value); const host = url.hostname.toLowerCase(); if (url.protocol !== 'https:' || url.username || url.password || url.port || host === 'localhost' || host.endsWith('.local') || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host === '::1') throw new Error('Remote asset URL is not allowed'); return url; };
const fetchSafe = async (value) => { let url = safeUrl(value); for (let hop = 0; hop < 4; hop += 1) { const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(120000) }); if (response.status < 300 || response.status > 399) return response; const location = response.headers.get('location'); if (!location) throw new Error('Remote asset redirect is invalid'); url = safeUrl(new URL(location, url).toString()); } throw new Error('Remote asset exceeded redirect limit'); };
const proxyToNetlify = (request, env) => {
  const origin = new URL(text(env, 'NETLIFY_API_ORIGIN') || 'https://audition-ai.netlify.app');
  if (origin.protocol !== 'https:') throw new Error('NETLIFY_API_ORIGIN must use HTTPS');
  const target = new URL(request.url);
  target.protocol = origin.protocol;
  target.host = origin.host;
  // This is a compatibility bridge during incremental migration: requests
  // already handled above remain edge-native; all other /api routes retain
  // their established Netlify Function implementation.
  return fetch(new Request(target, request));
};

const sepayConfig = (env) => { const merchant = text(env, 'SEPAY_MERCHANT_ID'); const secret = text(env, 'SEPAY_SECRET_KEY'); if (!merchant || !secret) throw new Error('Missing SePay environment variables'); return { merchant, secret, token: text(env, 'SEPAY_API_TOKEN') || text(env, 'SEPAY_USER_API_TOKEN'), sandbox: text(env, 'SEPAY_ENV') === 'sandbox' }; };
const sepayStatus = (payload) => { const raw = String(payload?.data?.order_status || payload?.data?.status || payload?.order?.order_status || payload?.order_status || payload?.status || payload?.transaction?.transaction_status || '').toUpperCase(); return ['PAID','SUCCESS','SUCCEEDED','COMPLETED','APPROVED','CAPTURED','SETTLED'].includes(raw) ? 'PAID' : ['CANCELLED','CANCELED','VOIDED'].includes(raw) ? 'CANCELLED' : ['FAILED','ERROR','EXPIRED','REJECTED'].includes(raw) ? 'FAILED' : raw || 'PENDING'; };
const sepayOrderCode = (payload) => String(payload?.order?.order_invoice_number || payload?.order_invoice_number || payload?.data?.order_invoice_number || payload?.custom_data?.orderCode || '').trim();
const sepayAmount = (payload) => { const value = payload?.order?.order_amount ?? payload?.data?.order_amount ?? payload?.transaction?.transaction_amount ?? payload?.amount_in ?? payload?.amount; const parsed = Number(String(value ?? '').replace(/,/g, '')); return Number.isFinite(parsed) ? parsed : null; };
const settleSePay = async (env, tx, payload, source) => {
  const status = sepayStatus(payload); const amount = sepayAmount(payload);
  if (status === 'PAID' && amount != null && amount !== Number(tx.amount_vnd)) throw new Error('Amount mismatch');
  const result = await rpc(env, 'settle_payment_transaction_by_id', { p_transaction_id: tx.id, p_provider_status: status, p_provider_payload: { gateway: 'sepay', source, reconciled_at: new Date().toISOString(), ...payload } });
  if (status === 'PAID') await rpc(env, 'mark_topup_giftcode_applied', { p_transaction_id: tx.id }).catch((error) => { if (!/function|schema|topup_gift_code/i.test(error.message)) throw error; });
  return result;
};
const reconcileSePay = async (env, limit = 10) => {
  const config = sepayConfig(env); if (!config.token) throw new Error('Missing SEPAY_API_TOKEN');
  const before = new Date(Date.now() - 60000).toISOString(); const since = new Date(Date.now() - 48 * 3600000).toISOString();
  const list = await db(env, `payment_transactions?select=id,amount_vnd,order_code,provider_order_code,status,created_at&status=eq.pending&or=(payment_method.eq.sepay,provider_payment_link_id.like.sepay:*)&created_at=gte.${encodeURIComponent(since)}&created_at=lte.${encodeURIComponent(before)}&order=created_at.desc&limit=${Math.min(Math.max(Number(limit) || 10, 1), 100)}`);
  if (!list.ok) throw new Error(`Unable to list payments (${list.status})`); const transactions = await list.json(); const base = config.sandbox ? 'https://pgapi-sandbox.sepay.vn/v1' : 'https://pgapi.sepay.vn/v1'; const auth = `Basic ${btoa(`${config.merchant}:${config.secret}`)}`; const results = [];
  for (const tx of transactions) { const code = String(tx.provider_order_code || tx.order_code || ''); if (!code) { results.push({ id: tx.id, skipped: 'missing_order_code' }); continue; } const response = await fetch(`${base}/order/detail/${encodeURIComponent(code)}`, { headers: { authorization: auth }, signal: AbortSignal.timeout(8000) }); const payload = await response.json().catch(() => ({})); if (!response.ok) { results.push({ id: tx.id, status: response.status, settled: false, reason: response.status === 404 ? 'order_not_found' : 'provider_lookup_failed' }); continue; } if (sepayStatus(payload) === 'PAID') { await settleSePay(env, tx, payload, 'order_detail_api'); results.push({ id: tx.id, settled: true }); } else results.push({ id: tx.id, settled: false, status: sepayStatus(payload) }); }
  const pendingOlderThanFiveMinutes = transactions.filter((tx) => String(tx.status || '').toLowerCase() === 'pending' && Date.now() - new Date(tx.created_at || 0).getTime() > 5 * 60 * 1000).length;
  const failed = results.filter((item) => item.status >= 500 || item.reason === 'provider_lookup_failed').length;
  return { checked: transactions.length, settled: results.filter((item) => item.settled).length, pendingOlderThanFiveMinutes, failed, results };
};

const runWatchdog = async (env) => {
  const result = {
    stale: await rpc(env, 'repair_stale_generated_queue_jobs', { p_pre_dispatch_grace_seconds: 15, p_max_recoveries: 8, p_max_pre_dispatch_age_minutes: 30, p_overdue_poll_grace_seconds: 120 }),
    cleanup: await rpc(env, 'cleanup_expired_operational_history', { p_limit: 100, p_retention_days: 7 }),
  };
  // Permit a safe staged API deployment before SePay credentials are copied.
  // Once all three are present, reconciliation becomes part of every cron run.
  if (text(env, 'SEPAY_MERCHANT_ID') && text(env, 'SEPAY_SECRET_KEY') && text(env, 'SEPAY_API_TOKEN')) {
    result.payments = await reconcileSePay(env, Number(text(env, 'SEPAY_RECONCILE_LIMIT') || 10));
  }
  return result;
};

const uploadTst = async (request, env, kind) => { await requireUser(request, env, true); const response = await fetch(`https://api.tramsangtao.com/v1/files/upload/${kind}`, { method: 'POST', headers: { authorization: `Bearer ${text(env, 'TST_API_KEY')}`, 'content-type': request.headers.get('content-type') || '' }, body: request.body, signal: AbortSignal.timeout(120000) }); return new Response(response.body, { status: response.status, headers: { 'content-type': response.headers.get('content-type') || 'application/json' } }); };
const submitVideoScript = async (request, env) => { const user = await requireUser(request, env); const payload = await request.json(); const created = await db(env, 'video_script_jobs', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ user_id: user.id, request_payload: payload }) }); const rows = await created.json(); if (!created.ok || !rows?.[0]?.id) throw new Error('VIDEO_SCRIPT_JOB_CREATE_FAILED'); const id = rows[0].id; const worker = text(env, 'VIDEO_SCRIPT_WORKER_URL'); const secret = text(env, 'VIDEO_SCRIPT_WORKER_SECRET'); if (!worker || !secret) throw new Error('VIDEO_SCRIPT_WORKER_URL is not configured'); const wake = await fetch(worker, { method: 'POST', headers: { 'content-type': 'application/json', 'x-worker-secret': secret }, body: JSON.stringify({ jobId: id }) }); if (!wake.ok) throw new Error(`VIDEO_SCRIPT_WORKER_LAUNCH_FAILED (${wake.status})`); return json({ jobId: id, status: 'queued' }, 202); };
const EDGE_CONFIG_KEYS = ['model_pricing', 'credit_packages', 'promotions', 'style_presets'];
const EDGE_CONFIG_REFRESH_MS = 60 * 60 * 1000;
const refreshEdgeConfig = async (env, force = false) => {
  if (!env.AUDITION_CONFIG_CACHE) return;
  if (!force) {
    const current = await env.AUDITION_CONFIG_CACHE.get('model_pricing', 'json');
    const cachedAt = new Date(String(current?.cachedAt || '')).getTime();
    if (cachedAt > 0 && Date.now() - cachedAt < EDGE_CONFIG_REFRESH_MS) return;
  }
  const queries = {
    model_pricing: 'model_pricing?select=*&order=model_id.asc,option_id.asc',
    credit_packages: 'credit_packages?select=id,name,credits_amount,price_vnd,tag,bonus_credits,is_featured,is_active,display_order,transfer_syntax&is_active=eq.true&order=display_order.asc',
    promotions: 'promotions?select=id,title,description,bonus_percent,start_time,end_time,is_active&is_active=eq.true&order=start_time.desc',
    style_presets: 'style_presets?select=*&is_active=eq.true&order=created_at.desc',
  };
  await Promise.all(EDGE_CONFIG_KEYS.map(async (key) => {
    const response = await db(env, queries[key]);
    if (!response.ok) throw new Error(`Unable to refresh ${key} cache (${response.status})`);
    const value = await response.json();
    await env.AUDITION_CONFIG_CACHE.put(key, JSON.stringify({ value, cachedAt: new Date().toISOString() }), { expirationTtl: 7200 });
  }));
};
const readEdgeConfig = async (env, key) => {
  if (!EDGE_CONFIG_KEYS.includes(key) || !env.AUDITION_CONFIG_CACHE) return null;
  const raw = await env.AUDITION_CONFIG_CACHE.get(key, 'json');
  return raw?.value ?? null;
};
const recordAnalyticsVisit = async (request, env) => {
  if (!env.AUDITION_ANALYTICS) return json({ accepted: false, reason: 'analytics_not_configured' }, 202);
  const body = await request.json().catch(() => ({}));
  await env.AUDITION_ANALYTICS.prepare(
    'INSERT INTO app_visits (user_id, visit_date, route, user_agent, created_at) VALUES (?, ?, ?, ?, datetime(\'now\'))',
  ).bind(body.userId || null, body.visitDate || new Date().toISOString().slice(0, 10), String(body.route || '').slice(0, 500), String(body.userAgent || '').slice(0, 500)).run();
  return json({ accepted: true }, 202);
};
const createDanceVideoOrder = async (request, env) => {
  const user = await requireUser(request, env);
  const body = await request.json().catch(() => ({}));
  const templateId = String(body.templateId || '').trim();
  const characterImageUrls = Array.isArray(body.characterImageUrls)
    ? body.characterImageUrls.filter((value) => typeof value === 'string' && value.length < 2048).slice(0, 8)
    : [];
  if (!templateId || characterImageUrls.length === 0) return json({ error: 'INVALID_ORDER_DATA' }, 400);
  const id = await rpc(env, 'create_dance_video_order', {
    p_user_id: user.id,
    p_template_id: templateId,
    p_character_image_urls: characterImageUrls,
    p_customer_name: String(body.customerName || '').slice(0, 120) || null,
    p_contact_zalo: String(body.contactZalo || '').slice(0, 120) || null,
    p_note: String(body.note || '').slice(0, 1000) || null,
  });
  const templateResponse = await db(env, `dance_video_templates?id=eq.${encodeURIComponent(templateId)}&select=title,price_vcoin&limit=1`);
  const template = templateResponse.ok ? (await templateResponse.json())?.[0] : null;
  const notifier = env.TELEGRAM_NOTIFIER;
  if (notifier && text(env, 'TELEGRAM_NOTIFY_WEBHOOK_SECRET')) {
    const notification = new Request('https://telegram-notifier.internal/dance-video-order', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-notify-secret': text(env, 'TELEGRAM_NOTIFY_WEBHOOK_SECRET') },
      body: JSON.stringify({ eventType: 'dance_video_order', app: 'Audition AI', order: {
        id: String(id), templateTitle: String(template?.title || templateId), customerName: String(body.customerName || '').slice(0, 120) || null,
        contactZalo: String(body.contactZalo || '').slice(0, 120) || null, characterImageCount: characterImageUrls.length,
        costVcoin: Number(template?.price_vcoin || 0), note: String(body.note || '').slice(0, 1000) || null, createdAt: new Date().toISOString(),
      } }),
    });
    const response = await notifier.fetch(notification);
    if (!response.ok) console.error(JSON.stringify({ worker: 'api', event: 'dance_video_notification_failed', status: response.status, orderId: id }));
  }
  return json({ id }, 201);
};
const readAnalyticsSummary = async (request, env) => {
  await requireUser(request, env, true);
  const result = await env.AUDITION_ANALYTICS.batch([
    env.AUDITION_ANALYTICS.prepare("SELECT count(*) AS total FROM app_visits WHERE created_at >= datetime('now', '-30 days')"),
    env.AUDITION_ANALYTICS.prepare("SELECT count(*) AS total FROM app_visits WHERE visit_date = date('now', 'localtime')"),
  ]);
  return json({ total: Number(result[0]?.results?.[0]?.total || 0), today: Number(result[1]?.results?.[0]?.total || 0), source: 'cloudflare-d1' });
};

async function handle(request, env, ctx) {
  const url = new URL(request.url); const path = url.pathname.replace(/^\/api\/?/, '');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (path === 'health') return json({ ok: true, worker: 'auditionai-api-worker' });
  if (path === 'edge-config' && request.method === 'GET') {
    const key = url.searchParams.get('key') || '';
    const value = await readEdgeConfig(env, key);
    if (value == null) return json({ error: 'Config unavailable' }, 404);
    return json({ key, value, source: 'cloudflare-kv' }, 200, { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' });
  }
  if (path === 'edge-config-refresh' && request.method === 'POST') {
    await requiredSecret(request, env, 'EDGE_CONFIG_REFRESH_SECRET', 'x-worker-secret');
    await refreshEdgeConfig(env, true);
    return json({ refreshed: true, keys: EDGE_CONFIG_KEYS });
  }
  if (path === 'analytics/visit' && request.method === 'POST') return recordAnalyticsVisit(request, env);
  if (path === 'analytics/summary' && request.method === 'GET') return readAnalyticsSummary(request, env);
  if (path === 'dance-video-order' && request.method === 'POST') return createDanceVideoOrder(request, env);
  if (path === 'sepay-checkout' && request.method === 'GET') { const raw = url.searchParams.get('payload') || ''; const payload = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0)))); const checkout = String(payload.checkoutUrl || ''); if (!/^https:\/\/pay(?:-sandbox)?\.sepay\.vn\//.test(checkout) || !payload.fields || typeof payload.fields !== 'object') return new Response('Invalid SePay checkout payload', { status: 400 }); const escaped = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); const fields = Object.entries(payload.fields).map(([key, value]) => `<input type="hidden" name="${escaped(key)}" value="${escaped(value)}">`).join(''); return new Response(`<!doctype html><meta charset="utf-8"><form id="p" method="post" action="${escaped(checkout)}">${fields}</form><script>p.submit()</script>`, { headers: { 'content-type': 'text/html; charset=utf-8' } }); }
  if ((path === 'sepay-ipn' || path === 'sepay-webhook')) { if (request.method === 'GET') return json({ success: true, message: 'SePay IPN endpoint is ready' }); if (request.method !== 'POST') return json({ error: 'Method Not Allowed' }, 405); await requiredSecret(request, env, 'SEPAY_SECRET_KEY', 'x-secret-key'); const payload = await request.json(); const code = sepayOrderCode(payload); const amount = sepayAmount(payload); const filter = code ? `or=(provider_order_code.eq.${encodeURIComponent(code)},order_code.eq.${encodeURIComponent(code)})` : `amount_vnd=eq.${amount ?? -1}`; const response = await db(env, `payment_transactions?select=id,amount_vnd,status&${filter}&order=created_at.desc&limit=1`); const rows = await response.json(); if (!rows?.[0]) return json({ success: true, ignored: true, reason: 'Unknown orderCode', orderCode: code }); return json({ success: true, data: await settleSePay(env, rows[0], payload, 'checkout_ipn') }); }
  if (path === 'sepay-reconcile-pending') { await requiredSecret(request, env, 'SEPAY_RECONCILE_SECRET', 'x-cron-secret'); return json(await reconcileSePay(env, Number(url.searchParams.get('limit') || 10))); }
  if (path === 'operations') { await requiredSecret(request, env, 'OPERATIONS_WORKER_SECRET', 'x-worker-secret'); ctx.waitUntil(runWatchdog(env).catch((error) => console.error(JSON.stringify({ lane: 'watchdog', error: error.message })))); return json({ accepted: true }, 202); }
  if (path === 'video-script-submit' && request.method === 'POST') return submitVideoScript(request, env);
  if (path === 'video-script-status' && request.method === 'GET') { const user = await requireUser(request, env); const id = url.searchParams.get('id') || ''; const response = await db(env, `video_script_jobs?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(user.id)}&select=status,script,error_message`); const rows = await response.json(); return rows?.[0] ? json({ status: rows[0].status, script: rows[0].script || null, error: rows[0].error_message || null }) : json({ error: 'Video script job not found.' }, 404); }
  if (path === 'tst-upload' && request.method === 'POST') return uploadTst(request, env, 'image');
  if (path === 'tst-upload-video' && request.method === 'POST') return uploadTst(request, env, 'video');
  if (path === 'storage-upload-url') { const user = await requireUser(request, env); if (request.method === 'GET') return json({ ready: true, provider: 'cloudflare-r2' }); if (request.method !== 'POST') return json({ error: 'Method Not Allowed' }, 405); const body = await request.json(); const type = String(body.contentType || '').toLowerCase().split(';', 1)[0]; if (!/^(image|video|audio)\/[a-z0-9.+-]+$/i.test(type)) return json({ error: 'Unsupported file type' }, 400); const folder = cleanSegment(body.folder) || 'inputs'; const isVideoLibrary = /^(video-templates|video-results|video-guides)(?:\/|$)/.test(folder); const isSeasonalAudio = /^seasonal-audio(?:\/|$)/.test(folder); if (isVideoLibrary && !type.startsWith('video/')) return json({ error: 'Video library storage only accepts video files.' }, 400); if (isSeasonalAudio && !type.startsWith('audio/')) return json({ error: 'Seasonal audio storage only accepts audio files.' }, 400); if (isVideoLibrary || isSeasonalAudio) await requireUser(request, env, true); const usesPermanentVideoBucket = isVideoLibrary || isSeasonalAudio; const key = usesPermanentVideoBucket ? `${folder}/${Date.now()}-${crypto.randomUUID()}.${extensionFor(type)}` : `users/${user.id}/${folder}/${Date.now()}-${crypto.randomUUID()}.${extensionFor(type)}`; const id = crypto.randomUUID(); const exp = Date.now() + 300000; const created = await db(env, 'cloudflare_upload_tokens', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ id, user_id: user.id, object_key: key, content_type: type, expires_at: new Date(exp).toISOString() }) }); if (!created.ok) throw new Error(`Unable to create upload token (${created.status})`); const token = await signUploadToken(env, { id, userId: user.id, key, contentType: type, exp }); const publicBase = usesPermanentVideoBucket ? text(env, 'R2_VIDEO_PUBLIC_URL') : text(env, 'R2_PUBLIC_URL'); return json({ provider: 'cloudflare-r2', uploadUrl: `${url.origin}/api/storage-upload?token=${encodeURIComponent(token)}`, publicUrl: `${publicBase.replace(/\/+$/, '')}/${key}`, expiresIn: 300 }); }
  if (path === 'storage-upload' && request.method === 'PUT') { const token = await verifyUploadToken(env, url.searchParams.get('token')); const key = String(token.key); const type = String(request.headers.get('content-type') || '').toLowerCase().split(';', 1)[0]; const usesPermanentVideoBucket = /^(video-templates|video-results|video-guides|seasonal-audio)(?:\/|$)/.test(key); if (type !== token.contentType || (!key.startsWith(`users/${token.userId}/`) && !usesPermanentVideoBucket) || !/^(?:users\/[\w-]+\/|(?:video-(?:templates|results|guides)|seasonal-audio)\/)[\w./-]+\.(png|jpg|jpeg|webp|gif|mp4|mov|webm|mp3|ogg|wav|m4a|aac|bin)$/i.test(key)) return json({ error: 'Invalid upload token scope' }, 403); const length = Number(request.headers.get('content-length') || 0); if (length > 50 * 1024 * 1024) return json({ error: 'File too large' }, 413); let bytes = new Uint8Array(await request.arrayBuffer()); if (bytes.length > 50 * 1024 * 1024) return json({ error: 'File too large' }, 413); if (type.startsWith('image/')) bytes = repairAndAssertCompleteUploadedImage(bytes, type); const consumed = await rpc(env, 'consume_cloudflare_upload_token', { p_id: token.id, p_user_id: token.userId, p_object_key: key, p_content_type: type }); if (consumed !== true) return json({ error: 'Upload token expired or already used' }, 401); await (usesPermanentVideoBucket ? env.VIDEO_BUCKET : env.RESULTS_BUCKET).put(key, bytes, { httpMetadata: { contentType: type } }); return new Response(null, { status: 204 }); }
  if (path === 'storage-delete' && request.method === 'POST') { const user = await requireUser(request, env); const { imageId } = await request.json(); const result = await db(env, `generated_images?id=eq.${encodeURIComponent(String(imageId || ''))}&select=id,user_id,image_url`); const rows = await result.json(); const image = rows?.[0]; if (!image) return json({ error: 'Not found' }, 404); if (image.user_id !== user.id) { await requireUser(request, env, true); } const key = r2KeyFromUrl(env, image.image_url); if (key) await env.RESULTS_BUCKET.delete(key); const deleted = await db(env, `generated_images?id=eq.${encodeURIComponent(image.id)}`, { method: 'DELETE' }); if (!deleted.ok) throw new Error('Unable to delete image metadata'); return json({ success: true }); }
  if (path === 'download-proxy' && request.method === 'GET') { await requireUser(request, env); const upstream = await fetchSafe(url.searchParams.get('url') || ''); if (!upstream.ok || !upstream.body) return json({ error: `Failed to fetch asset: ${upstream.status}` }, upstream.status || 502); const filename = String(url.searchParams.get('filename') || new URL(url.searchParams.get('url')).pathname.split('/').pop() || 'download').replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-').slice(0, 180); return new Response(upstream.body, { headers: { 'content-type': upstream.headers.get('content-type') || 'application/octet-stream', 'content-disposition': `attachment; filename="${filename}"`, 'cache-control': 'private, no-store' } }); }
  if (path === 'checkin-reward' && request.method === 'POST') return handleEdgeCheckinReward(request, env, { requireUser, db, rpc, json });
  if (path === 'cancel-generation-job' && request.method === 'POST') return handleEdgeCancelJob(request, env, { requireUser, db, rpc, json, text });
  if (path === 'rewards-action' && request.method === 'POST') return handleEdgeRewardsFastAction(request, env, { requireUser, db, rpc, json, proxyToNetlify });
  if (path === 'send-welcome-email' && request.method === 'POST') return handleEdgeSendWelcomeEmail(request, env, { requireUser, json, text });
  if (path === 'aellm-video-script' && request.method === 'POST') return handleEdgeAellmVideoScript(request, env, { requireUser, db, rpc, json, text });
  if (path === 'admin-r2-cleanup' && request.method === 'POST') { await requireUser(request, env, true); const body = await request.json(); const prefix = String(body.prefix || '').replace(/^\/+/, ''); if (!isCleanupInputPrefix(prefix)) return json({ error: 'Cleanup is restricted to inputs/. Video templates and delivery assets are protected.' }, 400); const start = new Date(`${body.startDate}T00:00:00.000Z`); const end = new Date(`${body.endDate}T00:00:00.000Z`); end.setUTCDate(end.getUTCDate() + 1); if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return json({ error: 'Invalid date range' }, 400); const listed = await env.RESULTS_BUCKET.list({ prefix, limit: 1000 }); const keys = listed.objects.filter((item) => item.uploaded >= start && item.uploaded < end && isCleanupEligibleR2Key(item.key)).slice(0, 500).map((item) => item.key); const dryRun = body.dryRun !== false; if (!dryRun && keys.length) await env.RESULTS_BUCKET.delete(keys); return json({ success: true, dryRun, matched: keys.length, deleted: dryRun ? 0 : keys.length, truncated: listed.truncated, samples: keys.slice(0, 20) }); }
  return proxyToNetlify(request, env);
}

export default { async fetch(request, env, ctx) { try { return withCors(await handle(request, env, ctx), request); } catch (error) { const status = Number(error?.status) || 500; console.error(JSON.stringify({ worker: 'api', path: new URL(request.url).pathname, status, error: error instanceof Error ? error.message : String(error) })); return withCors(json({ error: error instanceof Error ? error.message : 'Internal Server Error' }, status), request); } }, async scheduled(_event, env, ctx) { ctx.waitUntil(Promise.all([runWatchdog(env), refreshEdgeConfig(env)]).catch((error) => console.error(JSON.stringify({ lane: 'scheduled_api_maintenance', error: error.message })))); } };
