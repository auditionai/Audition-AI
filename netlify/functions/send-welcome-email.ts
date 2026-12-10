import type { Handler } from '@netlify/functions';
import { getServiceRoleClient, requireAuthenticatedUser } from './_supabase';
import { getEnvVar } from './_env-loader';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const NEW_ACCOUNT_WINDOW_MS = 24 * 60 * 60 * 1000;

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildWelcomeEmailHtml = (displayName: string) => {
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
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#111a2b;border:1px solid #1e2d45;border-radius:20px;overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 20px;background:linear-gradient(135deg,#0c2734 0%,#111a2b 65%);border-bottom:1px solid #1e2d45;">
                <div style="display:inline-block;padding:6px 12px;border-radius:999px;background:rgba(34,211,238,0.14);border:1px solid rgba(34,211,238,0.35);color:#67e8f9;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">
                  AUDITION AI STUDIO
                </div>
                <h1 style="margin:14px 0 6px;font-size:24px;line-height:1.25;color:#ffffff;font-weight:800;">
                  Chào mừng ${safeName} gia nhập Audition AI!
                </h1>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#94a3b8;">
                  Tài khoản của bạn đã sẵn sàng để tạo ảnh 3D, video AI và Motion Control chuẩn 4K cho nhân vật Audition.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0c1423;border:1px solid #1e2d45;border-radius:14px;padding:16px;">
                  <tr>
                    <td style="padding:14px 16px;font-size:13.5px;line-height:1.7;color:#cbd5e1;">
                      <div style="font-weight:700;color:#67e8f9;margin-bottom:6px;">Bạn có thể bắt đầu ngay với:</div>
                      <div>• <strong>Tạo Ảnh AI 3D</strong>: Ảnh đơn, Couple, Nhóm 3–8 nhân vật với GPT Image 2.6 &amp; Nano Banana 3.</div>
                      <div>• <strong>Tạo Video &amp; Motion Control</strong>: MiniMax H3 Motion Control, Kling &amp; Seedance giữ nguyên nét nhân vật.</div>
                      <div>• <strong>Nhận Vcoin miễn phí</strong>: Điểm danh hằng ngày và hoàn thành nhiệm vụ để nhận thưởng Vcoin.</div>
                    </td>
                  </tr>
                </table>

                <div style="margin-top:24px;text-align:center;">
                  <a href="https://auditionai.io.vn/home" target="_blank" rel="noreferrer" style="display:inline-block;padding:13px 28px;border-radius:999px;background:linear-gradient(90deg,#0ea5ad,#22d3ee);color:#04212a;font-size:14px;font-weight:800;text-decoration:none;">
                    Mở Audition AI Studio →
                  </a>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px 24px;border-top:1px solid #1e2d45;font-size:12px;line-height:1.6;color:#64748b;text-align:center;">
                Cần hỗ trợ? Hãy trả lời trực tiếp email này hoặc gửi về
                <a href="mailto:support@auditionai.io.vn" style="color:#38bdf8;text-decoration:none;font-weight:600;">support@auditionai.io.vn</a>.<br />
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

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const { user } = await requireAuthenticatedUser(event);
    const resendApiKey = getEnvVar('RESEND_API_KEY').trim();
    if (!resendApiKey) {
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ ok: false, skipped: true, reason: 'resend_not_configured' }),
      };
    }

    const admin = getServiceRoleClient();
    const { data: authData, error: authErr } = await admin.auth.admin.getUserById(user.id);
    if (authErr || !authData?.user) {
      return {
        statusCode: 404,
        headers,
        body: JSON.stringify({ error: 'User not found' }),
      };
    }

    const authUser = authData.user;
    const recipientEmail = String(authUser.email || '').trim();
    if (!recipientEmail) {
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ ok: false, skipped: true, reason: 'missing_email' }),
      };
    }

    const meta = (authUser.user_metadata || {}) as Record<string, any>;
    if (meta.welcome_email_sent_at) {
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ ok: true, skipped: true, reason: 'already_sent' }),
      };
    }

    const createdAtMs = authUser.created_at ? new Date(authUser.created_at).getTime() : 0;
    if (createdAtMs > 0 && Date.now() - createdAtMs > NEW_ACCOUNT_WINDOW_MS) {
      // Mark existing accounts so we do not repeatedly check them on every login.
      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...meta,
          welcome_email_sent_at: 'skipped_existing_account',
        },
      });
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ ok: true, skipped: true, reason: 'existing_account' }),
      };
    }

    const displayName =
      String(meta.full_name || meta.name || meta.display_name || '').trim() ||
      recipientEmail.split('@')[0];

    const fromAddress = (
      getEnvVar('WELCOME_EMAIL_FROM') || 'Audition AI <support@auditionai.io.vn>'
    ).trim();

    const resendResp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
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
      console.error('[send-welcome-email] Resend error:', resendResp.status, resendData);
      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({
          ok: false,
          error: resendData?.message || 'Failed to send welcome email',
        }),
      };
    }

    await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...meta,
        welcome_email_sent_at: new Date().toISOString(),
      },
    });

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: true, id: resendData?.id || null }),
    };
  } catch (error: any) {
    return {
      statusCode: error?.message === 'Unauthorized' ? 401 : 500,
      headers,
      body: JSON.stringify({ error: error?.message || 'Internal Server Error' }),
    };
  }
};
