import type { Handler } from '@netlify/functions';
import { fetchMaxH3Models, isMaxH3Configured } from './_maxh3-provider';
import { MAXH3_VIDEO_MODEL_SPECS } from '../../shared/maxh3Models';

export const handler: Handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  try {
    const force = event.queryStringParameters?.force === '1';
    const liveModels = await fetchMaxH3Models(force).catch(() => []);
    const liveMap = new Map<string, any>();
    for (const item of Array.isArray(liveModels) ? liveModels : []) {
      const id = String(item?.id || item?.model || '').trim().toLowerCase();
      if (id) liveMap.set(id, item);
    }

    const models = MAXH3_VIDEO_MODEL_SPECS.map((spec) => {
      const live = liveMap.get(spec.id);
      return {
        ...spec,
        livePerVideoVnd: live?.perVideo ?? live?.per_video ?? null,
        available: live ? live?.perVideo !== null : true,
      };
    });

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        configured: isMaxH3Configured(),
        models,
      }),
    };
  } catch (error: any) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: error?.message || 'Failed to load MaxH3 models',
      }),
    };
  }
};
