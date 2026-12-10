const TELEGRAM_API_BASE = 'https://api.telegram.org';
const MAX_TELEGRAM_MEDIA_BYTES = 5 * 1024 * 1024;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
    },
  });

const escapeHtml = (value) =>
  String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const truncate = (value, maxLength = 360) => {
  const normalized = String(value || '').trim();
  if (!normalized) return '';
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 3)}...`;
};

// Keep Telegram aligned with the app/admin queue: hide provider prefixes,
// error codes, and raw JSON from user-facing failure notifications.
const normalizeFailureMessage = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return 'Tạo thất bại do máy chủ AI (Đã hoàn Vcoin).';
  let message = raw;
  try {
    const parsed = JSON.parse(raw);
    message = typeof parsed === 'string' ? parsed : parsed?.error?.message || parsed?.error || parsed?.message || parsed?.detail || raw;
    if (typeof message !== 'string') message = JSON.stringify(message);
  } catch {
    const jsonStart = raw.indexOf('{');
    if (jsonStart >= 0) {
      try {
        const parsed = JSON.parse(raw.slice(jsonStart));
        message = parsed?.error?.message || parsed?.error || parsed?.message || parsed?.detail || raw;
      } catch { message = raw; }
    }
  }
  const lower = String(message).toLowerCase();
  if (lower.includes('rate_limit') || lower.includes('rate limit') || lower.includes('service busy') || lower.includes('too many requests')) {
    return 'Máy chủ AI quá tải hoặc gián đoạn kết nối (Đã hoàn Vcoin).';
  }
  if (lower.includes('provider returned no image') || lower.includes('returned no image') || lower.includes('no image')) {
    return 'Máy chủ AI quá tải hoặc gián đoạn kết nối (Đã hoàn Vcoin).';
  }
  if ((lower.includes('image') || lower.includes('img_url') || lower.includes('input') || lower.includes('file') || lower.includes('video'))
    && (lower.includes('invalid') || lower.includes('unsupported') || lower.includes('not found') || lower.includes('download') || lower.includes('decode') || lower.includes('read'))) {
    return 'Tệp hình ảnh hoặc video đầu vào không đọc được.';
  }
  if (lower.includes('prompt') && (lower.includes('too long') || lower.includes('length') || lower.includes('character') || lower.includes('maximum'))) {
    return 'Câu lệnh mô tả vượt quá số ký tự cho phép.';
  }
  if (lower.includes('moderation') || lower.includes('safety') || lower.includes('prohibited')) {
    return 'Nội dung hoặc ảnh mẫu không vượt qua bộ lọc an toàn AI.';
  }
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('502') || lower.includes('503') || lower.includes('504') || lower.includes('network')) {
    return 'Máy chủ AI quá tải hoặc gián đoạn kết nối (Đã hoàn Vcoin).';
  }
  if (/[À-ỹ]/u.test(String(message)) && !/^[A-Z0-9_]+_ERROR\b/i.test(String(message))) return truncate(String(message), 220);
  return 'Tạo thất bại do máy chủ AI (Đã hoàn Vcoin).';
};

const isHttpUrl = (value) => typeof value === 'string' && /^https?:\/\//i.test(value.trim());

const isVideoUrl = (value) =>
  /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(String(value || '')) ||
  /\/video\//i.test(String(value || ''));

const isImageUrl = (value) =>
  /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(String(value || '')) ||
  /\/image\//i.test(String(value || ''));

const normalizeUrls = (values) => {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter(isHttpUrl).map((value) => value.trim()))];
};

const getThreadId = (env) => {
  const raw = String(env.TELEGRAM_MESSAGE_THREAD_ID || '').trim();
  return raw ? raw : null;
};

const displayValue = (value, fallback = 'N/A') => {
  if (value === null || value === undefined) return fallback;
  const normalized = String(value).trim();
  return normalized ? normalized : fallback;
};

const formatIso = (value) => {
  if (!value) return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return displayValue(value);
  return date.toISOString().replace('T', ' ');
};

const formatBytes = (bytes) => {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) return 'unknown';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
};

const getPromptMeta = (payload) => {
  const prompt = String(payload?.job?.prompt || '').trim();
  return {
    text: prompt,
    length: prompt.length,
  };
};

const getProviderLabel = (payload) => {
  const job = payload?.job || {};
  const config = job?.config || {};
  const raw = job?.queuePayload && typeof job.queuePayload === 'object' ? job.queuePayload : {};
  const provider = config?.provider || raw.__targetProvider || raw.__provider || job?.provider;
  return String(provider || job?.engine || 'N/A').trim().toUpperCase();
};

const getDurationMinutes = (payload) => {
  const job = payload?.job || {};
  const start = new Date(job?.createdAt || '').getTime();
  const end = new Date(job?.finishedAt || '').getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 'N/A';
  return `${Math.max(0, (end - start) / 60000).toFixed(1)} phút`;
};

const getEventLabel = (eventType) => {
  switch (String(eventType || '').toLowerCase()) {
    case 'completed':
      return 'THÀNH CÔNG';
    case 'failed':
      return 'THẤT BẠI';
    case 'queue_alert':
      return 'CANH BAO HE THONG';
    case 'dance_video_order':
      return 'ĐƠN ĐẶT VIDEO AI MỚI';
    default:
      return 'ĐANG XỬ LÝ';
  }
};

const buildHeader = (appName, eventType) => {
  const eventLabel = getEventLabel(eventType);
  return `<b>${escapeHtml(appName)} | ${escapeHtml(eventLabel)}</b>`;
};

const getRoleLabel = (role) => {
  switch (role) {
    case 'character':
      return 'Nhân vật';
    case 'sample':
      return 'Mẫu pose';
    case 'source':
      return 'Ảnh gốc';
    case 'keyframe':
      return 'Keyframe';
    case 'motion':
      return 'Motion';
    case 'reference':
      return 'Tham chiếu';
    case 'style':
      return 'Style';
    default:
      return 'Input';
  }
};

const getShortId = (value) => {
  const normalized = String(value || '').trim();
  return normalized ? normalized.slice(0, 8) : 'N/A';
};

const normalizeInputMediaEntries = (payload) => {
  const inputMedia = Array.isArray(payload?.media?.inputMedia) ? payload.media.inputMedia : [];
  const normalized = [];
  const seen = new Set();

  for (const entry of inputMedia) {
    if (!entry || typeof entry !== 'object') continue;
    const url = typeof entry.url === 'string' ? entry.url.trim() : '';
    if (!isHttpUrl(url) || seen.has(url)) continue;
    seen.add(url);
    normalized.push({
      url,
      role: typeof entry.role === 'string' ? entry.role : 'reference',
      kind: entry.kind === 'video' ? 'video' : 'image',
      userProvided: entry.userProvided !== false,
    });
  }

  if (normalized.length > 0) {
    return normalized;
  }

  return normalizeUrls(payload?.media?.inputUrls).map((url) => ({
    url,
    role: 'reference',
    kind: isVideoUrl(url) ? 'video' : 'image',
    userProvided: true,
  }));
};

const buildSummaryLines = (payload) => {
  const job = payload?.job || {};
  const config = job?.config || {};
  const promptMeta = getPromptMeta(payload);
  const apiName = displayValue(job?.api || job?.provider || job?.server || 'N/A');
  const lines = [
    buildHeader(payload?.app || 'App', payload?.eventType || 'queued'),
    '',
    `API: <b>${escapeHtml(getProviderLabel(payload))}</b>`,
    `Thời gian tạo: ${escapeHtml(getDurationMinutes(payload))}`,
    `• Công cụ: <b>${escapeHtml(displayValue(job?.toolName || job?.queueKind))}</b>`,
    `• Người dùng: ${escapeHtml(displayValue(job?.displayName, 'Unknown'))} | ${escapeHtml(displayValue(job?.costVcoin ?? 0, '0'))} VC`,
    `• Model: ${escapeHtml(displayValue(config?.modelId || job?.engine))}`,
    `• Chế độ: ${escapeHtml(displayValue(config?.mode))} | ${escapeHtml(displayValue(job?.assetType, 'image'))}`,
    `• Cấu hình: ${escapeHtml(displayValue(config?.resolution))} | ${escapeHtml(displayValue(config?.speed))}`,
    `• App Job ID: <code>${escapeHtml(getShortId(job?.id))}</code>`,
    `• Prompt: đã ẩn (${escapeHtml(String(promptMeta.length))} ký tự)`,
  ];

  if (job?.providerJobId) {
    lines.splice(lines.length - 1, 0, `• Provider ID: <code>${escapeHtml(getShortId(job?.providerJobId))}</code>`);
  }

  if (payload?.eventType === 'completed') {
    lines.push(`• Hoàn tất: ${escapeHtml(formatIso(job?.finishedAt))}`);
  } else if (payload?.eventType === 'failed') {
    lines.push(`• Lỗi: ${escapeHtml(normalizeFailureMessage(job?.errorMessage))}`);
  } else {
    lines.push(`• Tạo lúc: ${escapeHtml(formatIso(job?.createdAt))}`);
  }

  return lines;
};

const buildTextMessage = (payload, extraLines = []) => {
  return [...buildSummaryLines(payload), ...(extraLines.length > 0 ? ['', ...extraLines] : [])].join('\n');
};

const formatAlertDetailValue = (value) => {
  if (value === null || value === undefined) return 'N/A';
  if (typeof value === 'object') {
    try {
      return truncate(JSON.stringify(value), 260);
    } catch {
      return '[object]';
    }
  }
  return truncate(String(value), 260);
};

const buildAlertMessage = (payload) => {
  const alert = payload?.alert || {};
  const details = alert?.details && typeof alert.details === 'object' ? alert.details : {};
  const lines = [
    buildHeader(payload?.app || 'App', payload?.eventType || 'queue_alert'),
    '',
    `- Tieu de: <b>${escapeHtml(displayValue(alert?.title, 'Operational alert'))}</b>`,
    `- Muc do: ${escapeHtml(displayValue(alert?.severity, 'warning'))}`,
    `- Key: <code>${escapeHtml(displayValue(alert?.key, 'N/A'))}</code>`,
    `- Tao luc: ${escapeHtml(formatIso(alert?.createdAt))}`,
  ];

  for (const [key, value] of Object.entries(details).slice(0, 12)) {
    lines.push(`- ${escapeHtml(key)}: ${escapeHtml(formatAlertDetailValue(value))}`);
  }

  return lines.join('\n');
};

const buildDanceVideoOrderMessage = (payload) => {
  const order = payload?.order || {};
  return [
    buildHeader(payload?.app || 'Audition AI', 'dance_video_order'),
    '',
    `• Công cụ: <b>Đặt làm Video AI</b>`,
    `• Khách hàng: ${escapeHtml(displayValue(order.customerName, 'Chưa cung cấp'))} | ${escapeHtml(displayValue(order.costVcoin, '0'))} VC`,
    `• Mẫu video: <b>${escapeHtml(displayValue(order.templateTitle))}</b>`,
    `• Zalo liên hệ: ${escapeHtml(displayValue(order.contactZalo, 'Chưa cung cấp'))}`,
    `• Ảnh nhân vật: ${escapeHtml(displayValue(order.characterImageCount, '0'))} ảnh`,
    `• Ghi chú: ${escapeHtml(truncate(order.note || 'Không có', 260))}`,
    `• Mã đơn: <code>${escapeHtml(getShortId(order.id))}</code>`,
    `• Tạo lúc: ${escapeHtml(formatIso(order.createdAt))}`,
  ].join('\n');
};

const buildMediaCaption = (payload, extraLines = []) =>
  truncate(
    [...buildSummaryLines(payload), ...(extraLines.length > 0 ? ['', ...extraLines] : [])].join('\n'),
    1020,
  );

const sendLinkMessages = async (env, links, threadIdOverride = null) => {
  if (!links.length) return;
  const prefix = '<b>Link media</b>\n';
  let message = prefix;
  for (const link of links) {
    if (`${message}${link}\n`.length > 3900) {
      await sendText(env, message, threadIdOverride);
      message = prefix;
    }
    message += `${link}\n`;
  }
  if (message !== prefix) await sendText(env, message.trim(), threadIdOverride);
};

const collectCandidateMedia = (payload) => {
  const candidates = [];
  const outputUrl = isHttpUrl(payload?.media?.outputUrl) ? payload.media.outputUrl.trim() : null;

  if (payload?.eventType === 'completed' && outputUrl) {
    candidates.push({
      url: outputUrl,
      role: 'output',
      kind: isVideoUrl(outputUrl) ? 'video' : 'image',
      primary: true,
    });
  }

  return candidates;
};

const buildMediaLinks = (payload, shownUrls = []) => {
  const shown = new Set(shownUrls);
  const lines = [];
  const inputMedia = normalizeInputMediaEntries(payload);
  const outputUrl = isHttpUrl(payload?.media?.outputUrl) ? payload.media.outputUrl.trim() : null;

  if (outputUrl && !shown.has(outputUrl)) {
    lines.push(`• Kết quả: <a href="${escapeHtml(outputUrl)}">mở</a>`);
  }

  for (const entry of inputMedia) {
    if (shown.has(entry.url)) continue;
    if (entry.userProvided === false && entry.role === 'style') continue;
    lines.push(`• ${getRoleLabel(entry.role)}: <a href="${escapeHtml(entry.url)}">mở</a>`);
  }

  return lines;
};

const telegramUrl = (env, method) => `${TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`;
const telegramChatId = (env) => String(env.TELEGRAM_CHAT_ID || '').trim();

async function sendTelegramRequest(env, method, body) {
  const response = await fetch(telegramUrl(env, method), {
    method: 'POST',
    headers: body instanceof URLSearchParams
      ? { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' }
      : undefined,
    body,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Telegram ${method} failed: ${response.status} ${text || response.statusText}`);
  }

  return response.json();
}

async function sendText(env, text, threadIdOverride = null) {
  const body = new URLSearchParams();
  body.set('chat_id', telegramChatId(env));
  body.set('parse_mode', 'HTML');
  body.set('disable_web_page_preview', 'true');
  body.set('text', text);

  const threadId = threadIdOverride || getThreadId(env);
  if (threadId) body.set('message_thread_id', threadId);

  return sendTelegramRequest(env, 'sendMessage', body);
}

async function probeMedia(url) {
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return { ok: false, sizeBytes: null, contentType: null };
    }

    const contentLength = response.headers.get('content-length');
    const contentType = response.headers.get('content-type');
    return {
      ok: true,
      sizeBytes: contentLength ? Number(contentLength) : null,
      contentType: contentType || null,
    };
  } catch {
    return { ok: false, sizeBytes: null, contentType: null };
  }
}

const isVideoByContentType = (contentType) => /^video\//i.test(String(contentType || '').trim());
const isImageByContentType = (contentType) => /^image\//i.test(String(contentType || '').trim());

const getTelegramMediaType = (url, mediaInfo, fallbackKind = 'image') => {
  if (fallbackKind === 'video' || isVideoUrl(url) || isVideoByContentType(mediaInfo?.contentType)) {
    return 'video';
  }
  return 'photo';
};

async function sendMedia(env, item, caption = '', threadIdOverride = null) {
  const method = item.type === 'video' ? 'sendVideo' : 'sendPhoto';
  const mediaField = method === 'sendVideo' ? 'video' : 'photo';
  const body = new URLSearchParams();

  body.set('chat_id', telegramChatId(env));
  body.set(mediaField, item.url);
  if (caption) body.set('caption', truncate(caption, 900));
  body.set('parse_mode', 'HTML');

  const threadId = threadIdOverride || getThreadId(env);
  if (threadId) body.set('message_thread_id', threadId);

  try {
    return await sendTelegramRequest(env, method, body);
  } catch (error) {
    await sendText(env, buildTextMessage(item.payload, [`• Không gửi được media trực tiếp: <a href="${escapeHtml(item.url)}">mở</a>`]));
    return { ok: false, fallback: true, error: String(error) };
  }
}

async function sendSingleJobMessage(env, payload) {
  const candidates = collectCandidateMedia(payload);
  const inspected = [];

  for (const candidate of candidates) {
    const mediaInfo = await probeMedia(candidate.url);
    const sizeBytes = mediaInfo?.sizeBytes;
    inspected.push({
      ...candidate,
      mediaInfo,
      sizeBytes,
      type: getTelegramMediaType(candidate.url, mediaInfo, candidate.kind),
      tooLarge: Number.isFinite(sizeBytes) && sizeBytes > MAX_TELEGRAM_MEDIA_BYTES,
      payload,
    });
  }

  const eligibleMedia = inspected.filter((item) => {
    if (item.tooLarge) return false;
    if (item.type === 'photo') {
      return isImageUrl(item.url) || isImageByContentType(item.mediaInfo?.contentType);
    }
    return isVideoUrl(item.url) || isVideoByContentType(item.mediaInfo?.contentType);
  });

  if (eligibleMedia.length === 1) {
    const item = eligibleMedia[0];
    await sendMedia(env, item, buildMediaCaption(payload));
    await sendLinkMessages(env, buildMediaLinks(payload, [item.url]));
    return;
  }

  const extraLinks = buildMediaLinks(payload);
  await sendText(env, buildTextMessage(payload));
  await sendLinkMessages(env, extraLinks);
}

async function handleNotification(env, payload) {
  if (String(payload?.eventType || '').toLowerCase() === 'queued') {
    return;
  }

  if (String(payload?.eventType || '').toLowerCase() === 'queue_alert') {
    await sendText(env, buildAlertMessage(payload));
    return;
  }

  if (String(payload?.eventType || '').toLowerCase() === 'dance_video_order') {
    const danceThreadId = String(env.TELEGRAM_DANCE_ORDER_THREAD_ID || '').trim() || null;
    const summaryText = buildDanceVideoOrderMessage(payload);
    const charUrls = normalizeUrls(payload?.order?.characterImageUrls);
    if (charUrls.length > 0) {
      await sendMedia(env, { url: charUrls[0], type: 'photo', payload }, summaryText, danceThreadId);
      if (charUrls.length > 1) {
        const extraLinks = charUrls.slice(1).map((u, idx) => `• Nhân vật ${idx + 2}: <a href="${escapeHtml(u)}">mở</a>`);
        await sendLinkMessages(env, extraLinks, danceThreadId);
      }
    } else {
      await sendText(env, summaryText, danceThreadId);
    }
    return;
  }

  await sendSingleJobMessage(env, payload);
}

export default {
  async fetch(request, env) {
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID || !env.TELEGRAM_WEBHOOK_SECRET) {
      return json(
        {
          ok: false,
          error: 'Missing TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, or TELEGRAM_WEBHOOK_SECRET',
        },
        500,
      );
    }

    if (request.method === 'GET') {
      return json({
        ok: true,
        service: 'telegram-notify-worker',
      });
    }

    if (request.method !== 'POST') {
      return json({ ok: false, error: 'Method Not Allowed' }, 405);
    }

    const incomingSecret = request.headers.get('x-notify-secret') || '';
    if (incomingSecret !== env.TELEGRAM_WEBHOOK_SECRET) {
      return json({ ok: false, error: 'Unauthorized' }, 401);
    }

    try {
      const payload = await request.json();
      await handleNotification(env, payload);
      return json({ ok: true });
    } catch (error) {
      return json(
        {
          ok: false,
          error: error instanceof Error ? error.message : 'Unknown worker error',
        },
        500,
      );
    }
  },
};
