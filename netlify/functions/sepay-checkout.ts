import type { Handler } from '@netlify/functions';
import { decodeSePayCheckoutPayload } from './_sepay';

const escapeHtml = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const handler: Handler = async (event) => {
  try {
    const encodedPayload = event.queryStringParameters?.payload || '';
    if (!encodedPayload) {
      return { statusCode: 400, body: 'Missing checkout payload' };
    }

    const payload = decodeSePayCheckoutPayload(encodedPayload);
    const checkoutUrl = String(payload.checkoutUrl || '');
    const fields = payload.fields && typeof payload.fields === 'object' ? payload.fields : null;

    if (!checkoutUrl.startsWith('https://pay.sepay.vn/') && !checkoutUrl.startsWith('https://pay-sandbox.sepay.vn/')) {
      return { statusCode: 400, body: 'Invalid SePay checkout URL' };
    }
    if (!fields) {
      return { statusCode: 400, body: 'Invalid SePay checkout fields' };
    }

    const inputs = Object.entries(fields)
      .map(([key, value]) => `<input type="hidden" name="${escapeHtml(key)}" value="${escapeHtml(value)}" />`)
      .join('\n');

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      },
      body: `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>SePay Checkout</title>
  </head>
  <body style="margin:0;background:#ffffff">
    <form id="sepayForm" action="${escapeHtml(checkoutUrl)}" method="POST" style="display:none">
      ${inputs}
      <noscript><button type="submit">Mở cổng thanh toán SePay</button></noscript>
    </form>
    <script>document.getElementById('sepayForm').submit();</script>
  </body>
</html>`,
    };
  } catch (error: any) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: error?.message || 'Invalid SePay checkout payload' }),
    };
  }
};
