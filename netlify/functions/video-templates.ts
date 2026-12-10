import type { Handler } from '@netlify/functions';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

const UPSTREAM_BASE = 'https://api.tramsangtao.com/api/prompts';

const ALLOWED_MODEL_RE = /(seedance|kling|grok)/i;

const isAllowedVideoTemplate = (item: any) => {
  const raw = `${String(item?.model || '')} ${String(item?.model_label || '')}`;
  return ALLOWED_MODEL_RE.test(raw);
};

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const qs = event.queryStringParameters || {};
    const detailId = String(qs.id || '').trim();
    const requestedModel = String(qs.model || '').trim();
    const limit = Math.min(40, Math.max(1, Number(qs.limit || 20) || 20));

    let targetUrl = '';
    if (detailId) {
      targetUrl = `${UPSTREAM_BASE}/${encodeURIComponent(detailId)}`;
    } else {
      const q = String(qs.q || '').trim();
      const sort = qs.sort === 'random' ? 'random' : 'newest';
      const page = Math.max(1, Number(qs.page || 1) || 1);
      const upstreamLimit = !requestedModel || requestedModel === 'all' ? Math.min(60, limit * 2) : limit;

      const params = new URLSearchParams({
        media_type: 'video',
        sort,
        page: String(page),
        limit: String(upstreamLimit),
      });
      if (sort === 'random' && qs.seed) params.set('seed', String(qs.seed));
      if (requestedModel && requestedModel !== 'all') params.set('model', requestedModel);

      if (q) {
        params.set('q', q);
        targetUrl = `${UPSTREAM_BASE}/search?${params.toString()}`;
      } else {
        targetUrl = `${UPSTREAM_BASE}?${params.toString()}`;
      }
    }

    const upstreamRes = await fetch(targetUrl, {
      headers: { Accept: 'application/json' },
    });

    const text = await upstreamRes.text();
    if (!upstreamRes.ok) {
      return {
        statusCode: upstreamRes.status,
        headers,
        body: text || JSON.stringify({ error: 'Upstream error' }),
      };
    }

    if (detailId) {
      return { statusCode: 200, headers, body: text };
    }

    const parsed = JSON.parse(text || '{}');
    const filteredPrompts = Array.isArray(parsed.prompts)
      ? parsed.prompts.filter(isAllowedVideoTemplate).slice(0, limit)
      : [];

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        ...parsed,
        prompts: filteredPrompts,
      }),
    };
  } catch (error: any) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: error?.message || 'Failed to fetch video templates' }),
    };
  }
};
