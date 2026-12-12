import "server-only";

export type MailResult = { ok: true } | { ok: false; error: string };

export const emailConfigured = () => !!process.env.RESEND_API_KEY;

const FROM = () => process.env.EMAIL_FROM || "CallWale AI <onboarding@resend.dev>";

/** Sends one transactional email through Resend. The API key stays on the server. */
export async function sendEmail(args: { to: string; subject: string; html: string; text: string }): Promise<MailResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "Email is not configured." };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM(), to: [args.to], subject: args.subject, html: args.html, text: args.text }),
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    console.error(`[email] resend failed: status=${res.status} message=${body.message}`);
    return { ok: false, error: body.message ?? `Email provider returned ${res.status}.` };
  } catch (e) {
    console.error("[email] resend request failed", e);
    return { ok: false, error: "Could not reach the email provider." };
  }
}

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Branded single-button email: emerald header, clear button, plain-link fallback, footer. */
export function actionEmail(args: { heading: string; intro: string; button: string; url: string; footer: string }) {
  const url = esc(args.url);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(args.heading)}</title></head>
<body style="margin:0;padding:0;background:#f4f3ee;font-family:Inter,'Segoe UI',Helvetica,Arial,sans-serif;color:#14201b;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(args.intro)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f3ee"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="520" cellpadding="0" cellspacing="0" style="width:100%;max-width:520px">
<tr><td style="padding:0 4px 18px;font-size:20px;font-weight:700;letter-spacing:-0.2px;color:#0f5c45">CallWale<span style="color:#d97706"> AI</span></td></tr>
<tr><td style="background:#ffffff;border:1px solid #e3e1d8;border-radius:16px;overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="height:4px;background:#0f5c45;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:36px 36px 12px">
<h1 style="margin:0 0 12px;font-size:22px;line-height:30px;font-weight:700;letter-spacing:-0.3px;color:#14201b">${esc(args.heading)}</h1>
<p style="margin:0 0 28px;font-size:15px;line-height:24px;color:#4a5750">${esc(args.intro)}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:10px;background:#0f5c45">
<a href="${url}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:10px">${esc(args.button)}</a>
</td></tr></table>
</td></tr>
<tr><td style="padding:24px 36px 8px">
<p style="margin:0 0 6px;font-size:12px;line-height:18px;color:#6b776f">Button not working? Paste this link into your browser:</p>
<p style="margin:0;font-size:12px;line-height:18px;word-break:break-all"><a href="${url}" style="color:#0f5c45;text-decoration:underline">${url}</a></p>
</td></tr>
<tr><td style="padding:16px 36px 32px"><p style="margin:0;padding-top:16px;border-top:1px solid #eceae2;font-size:13px;line-height:20px;color:#6b776f">${esc(args.footer)}</p></td></tr>
</table></td></tr>
<tr><td style="padding:20px 4px 0;font-size:12px;line-height:18px;color:#8a948d">CallWale AI &middot; AI voice agents for Indian businesses<br>You received this because someone used your email address on callwale.com.</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${args.heading}\n\n${args.intro}\n\n${args.button}: ${args.url}\n\n${args.footer}\n\nCallWale AI`;
  return { html, text };
}
