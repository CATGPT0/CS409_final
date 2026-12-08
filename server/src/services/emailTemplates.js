// HTML + text bodies for outgoing email. Keep styles inline: most mail clients drop <style>.
// T2.3 adds the booking / reminder / waitlist templates here using `layout()` and `button()`.
import { env } from '../config/env.js';

export function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** A primary call-to-action button that also works in Outlook. */
export function button(href, label) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0"><tr><td style="border-radius:9px;background:#136e9d">
<a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 22px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:9px">${escapeHtml(label)}</a>
</td></tr></table>`;
}

/** Wraps body HTML in the OpenRoom email frame. */
export function layout({ preheader = '', bodyHtml }) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OpenRoom</title></head>
<body style="margin:0;padding:0;background:#f6f8fc;font-family:Inter,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#17334a">
<span style="display:none;max-height:0;overflow:hidden">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f8fc;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border:1px solid #e3eaf1;border-radius:16px">
<tr><td style="padding:26px 28px 6px;font-size:20px;font-weight:800;letter-spacing:-0.4px;color:#156b99">OpenRoom</td></tr>
<tr><td style="padding:6px 28px 28px;font-size:15px;line-height:1.6">${bodyHtml}</td></tr>
</table>
<p style="font-size:12px;color:#8296a7;margin:16px 0 0">OpenRoom · Grainger Engineering Library study rooms · CS 409 project</p>
</td></tr></table></body></html>`;
}

/** Verification email (T1.2). `token` is the raw token; only its hash is stored. */
export function verifyEmail({ name, token }) {
  const link = `${env.APP_URL}/verify-email?token=${encodeURIComponent(token)}`;
  const first = String(name || '').split(/\s+/)[0] || 'there';
  const subject = 'Verify your OpenRoom account';
  const html = layout({
    preheader: 'Confirm your Illinois email to start booking study rooms.',
    bodyHtml: `<p style="margin:0 0 12px">Hi ${escapeHtml(first)},</p>
<p style="margin:0">Confirm your Illinois email address to start booking Grainger study rooms with OpenRoom.</p>
${button(link, 'Verify my email')}
<p style="margin:0 0 12px;font-size:13px;color:#607587">This link expires in 24 hours. If the button doesn't work, paste this address into your browser:<br>
<a href="${escapeHtml(link)}" style="color:#136e9d;word-break:break-all">${escapeHtml(link)}</a></p>
<p style="margin:0;font-size:13px;color:#607587">Didn't sign up? You can ignore this email.</p>`,
  });
  const text = `Hi ${first},

Confirm your Illinois email address to start booking Grainger study rooms with OpenRoom:

${link}

This link expires in 24 hours. Didn't sign up? You can ignore this email.`;
  return { subject, html, text };
}
