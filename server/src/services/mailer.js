// Outgoing email (SPEC §9). EMAIL_PROVIDER selects the transport:
//   console  print the message (with its links) to the server log (default; no credentials needed)
//   smtp     Nodemailer with SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS
//   brevo    Brevo transactional API over HTTPS (BREVO_API_KEY, MAIL_FROM)
//
// Safety rules:
//   * Seeded demo accounts (`isDemo: true`) always go to the console: their addresses are made up
//     and may belong to real students.
//   * Invitations to NetIDs without an account are only emailed when EMAIL_INVITES_TO_UNREGISTERED=true.
//   * sendMail never throws: a failed email is logged and the in-app notification is the fallback.
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const PROVIDERS = ['console', 'smtp', 'brevo'];

let smtpTransport = null;
let warnedFallback = false;

/** The provider actually used, falling back to console when the configured one is incomplete. */
export function activeProvider() {
  const p = env.EMAIL_PROVIDER.toLowerCase();
  let missing = [];
  if (p === 'smtp') missing = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'].filter((k) => !env[k]);
  else if (p === 'brevo') missing = ['BREVO_API_KEY', 'MAIL_FROM'].filter((k) => !env[k]);
  else if (!PROVIDERS.includes(p)) missing = [`a valid EMAIL_PROVIDER (got "${p}")`];

  if (missing.length === 0) return p;
  if (!warnedFallback) {
    console.warn(`[mail] EMAIL_PROVIDER=${p} needs ${missing.join(', ')}. Printing emails to the console instead.`);
    warnedFallback = true;
  }
  return 'console';
}

function logToConsole({ to, subject, text }, reason) {
  const line = '─'.repeat(60);
  console.log(`\n[mail:console${reason ? ` · ${reason}` : ''}]\n${line}\nTo: ${to}\nSubject: ${subject}\n\n${text}\n${line}\n`);
}

async function sendSmtp({ to, subject, html, text }) {
  smtpTransport ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  await smtpTransport.sendMail({ from: { name: env.MAIL_FROM_NAME, address: env.MAIL_FROM }, to, subject, html, text });
}

async function sendBrevo({ to, subject, html, text }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: env.MAIL_FROM, name: env.MAIL_FROM_NAME },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Brevo responded ${res.status}: ${body.slice(0, 300)}`);
  }
}

/**
 * Sends one email. Resolves to { ok, provider }; never rejects.
 *
 * @param {object} msg
 * @param {string} msg.to
 * @param {string} msg.subject
 * @param {string} msg.html
 * @param {string} msg.text          plain-text version (also what the console provider prints)
 * @param {boolean} [msg.isDemo]     recipient is a seeded demo account → console only
 * @param {boolean} [msg.unregistered] recipient has no account (an invite) → only if EMAIL_INVITES_TO_UNREGISTERED
 */
export async function sendMail({ to, subject, html, text, isDemo = false, unregistered = false }) {
  if (unregistered && !env.EMAIL_INVITES_TO_UNREGISTERED) {
    return { ok: false, provider: 'skipped' };
  }

  const provider = isDemo ? 'console' : activeProvider();
  try {
    if (provider === 'smtp') await sendSmtp({ to, subject, html, text });
    else if (provider === 'brevo') await sendBrevo({ to, subject, html, text });
    else logToConsole({ to, subject, text }, isDemo && env.EMAIL_PROVIDER !== 'console' ? 'demo account' : '');
    return { ok: true, provider };
  } catch (err) {
    console.error(`[mail] ${provider} failed for "${subject}" to ${to}: ${err.message}`);
    return { ok: false, provider };
  }
}

/** Sends to a User document, applying the demo-account rule. */
export function sendMailToUser(user, msg) {
  return sendMail({ ...msg, to: user.email, isDemo: Boolean(user.isDemo) });
}
