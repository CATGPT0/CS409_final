// HTML + text bodies for outgoing email. Keep styles inline: most mail clients drop <style>.
// Each template returns { subject, html, text }.
import { env } from '../config/env.js';
import { RULES } from '../config/rules.js';
import { dateLabel, hoursRangeLabel, timeLabel, dateTimeLabel } from '../utils/format.js';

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

const firstName = (name) => String(name || '').split(/\s+/)[0] || 'there';

/**
 * Builds a short notification email from plain-text parts (escaped for HTML here).
 *
 * @param {object} p
 * @param {string} p.name        recipient's name, for the greeting
 * @param {string} p.subject
 * @param {string} [p.preheader] inbox preview line
 * @param {string[]} p.lines     paragraphs
 * @param {{ path: string, label: string }} [p.cta]  in-app path, e.g. '/bookings?highlight=…'
 * @param {string} [p.footnote]  small grey text under the button
 */
function notice({ name, subject, preheader = '', lines, cta, footnote }) {
  const link = cta ? `${env.APP_URL}${cta.path}` : null;
  const greeting = `Hi ${firstName(name)},`;
  const html = layout({
    preheader: preheader || lines[0],
    bodyHtml: [
      `<p style="margin:0 0 12px">${escapeHtml(greeting)}</p>`,
      ...lines.map((l) => `<p style="margin:0 0 12px">${escapeHtml(l)}</p>`),
      link ? button(link, cta.label) : '',
      footnote ? `<p style="margin:0;font-size:13px;color:#607587">${escapeHtml(footnote)}</p>` : '',
    ].join('\n'),
  });
  const text = [greeting, '', ...lines.flatMap((l) => [l, '']), ...(link ? [`${cta.label}: ${link}`, ''] : []), footnote ?? '']
    .join('\n')
    .trim();
  return { subject, html, text };
}

/** "Room 201 · Tue, Dec 8 · 2–4 PM" */
const when = (b, roomName) => `${roomName} · ${dateLabel(b.date)} · ${hoursRangeLabel(b.hours)}`;
const bookingPath = (b) => `/bookings?highlight=${b._id}`;

/** Owner: booking made (direct or claimed from the waitlist). */
export function bookingCreated({ name, booking, roomName }) {
  const claimed = booking.source === 'waitlist';
  return notice({
    name,
    subject: `${claimed ? 'Claimed' : 'Booked'}: ${when(booking, roomName)}`,
    lines: [
      `${roomName} is yours on ${dateLabel(booking.date)}, ${hoursRangeLabel(booking.hours)}.`,
      `Check in at the door by ${timeLabel(booking.checkinDeadline)} (scan the QR code or type the room code), or the room is released to the waitlist.`,
    ],
    cta: { path: bookingPath(booking), label: 'View booking' },
    footnote: 'Plans changed? Release the room from My Bookings so someone else can use it.',
  });
}

/** Registered invitee: added to someone's booking. */
export function invited({ name, booking, roomName, ownerName }) {
  return notice({
    name,
    subject: `${ownerName} added you to ${when(booking, roomName)}`,
    lines: [
      `${ownerName} booked ${roomName} on ${dateLabel(booking.date)}, ${hoursRangeLabel(booking.hours)} and added you to the group.`,
      'Anyone in the group can check in at the door, so the room stays yours even if you arrive first.',
    ],
    cta: { path: bookingPath(booking), label: 'See the booking' },
  });
}

/** Owner + members: the booking starts in about 30 minutes. */
export function reminder({ name, booking, roomName }) {
  return notice({
    name,
    subject: `Starting soon: ${when(booking, roomName)}`,
    lines: [
      `Your booking for ${roomName} starts at ${timeLabel(booking.startAt)}.`,
      `Still coming? Let your group know with "I'm coming". Check in at the door by ${timeLabel(booking.checkinDeadline)}, or the room is released to students on the waitlist.`,
      'Not going to make it? Release the room now so someone else can use it.',
    ],
    cta: { path: bookingPath(booking), label: "I'm coming / Release" },
  });
}

/** Waitlisted user: a slot opened up and is held for them for a few minutes. */
export function offer({ name, entry, roomName }) {
  return notice({
    name,
    subject: `${roomName} is free at ${hoursRangeLabel([entry.hour])}: claim it by ${timeLabel(entry.offerExpiresAt)}`,
    lines: [
      `Good news: ${roomName} on ${dateLabel(entry.date)}, ${hoursRangeLabel([entry.hour])} was released, and you're first in line.`,
      `It's held for you until ${timeLabel(entry.offerExpiresAt)} (${RULES.OFFER_WINDOW_MIN} minutes). After that it goes to the next student.`,
    ],
    cta: { path: '/waitlist', label: 'Claim the room' },
  });
}

/** Owner + members: nobody checked in, so the booking was released. */
export function releasedNoShow({ name, booking, roomName, isOwner }) {
  return notice({
    name,
    subject: `Released: ${when(booking, roomName)}`,
    lines: [
      `Nobody checked in to ${roomName} by ${timeLabel(booking.checkinDeadline)}, so the booking was released and offered to the waitlist.`,
      isOwner
        ? `It still counts toward your ${RULES.MAX_BOOKINGS_PER_WEEK} reservations this week. ${RULES.NO_SHOW_HOLD_THRESHOLD} missed bookings in 30 days block peak hours for ${RULES.NO_SHOW_HOLD_DAYS} days.`
        : 'Next time, anyone in the group can check in to keep the room.',
    ],
    cta: { path: '/bookings?tab=history', label: 'See my bookings' },
  });
}

/** Members: the owner released the booking. */
export function cancelledByOwner({ name, booking, roomName, ownerName }) {
  return notice({
    name,
    subject: `Cancelled: ${when(booking, roomName)}`,
    lines: [`${ownerName} released the group's booking for ${roomName} on ${dateLabel(booking.date)}, ${hoursRangeLabel(booking.hours)}.`],
    cta: { path: '/', label: 'Find another room' },
  });
}

/** Owner: too many no-shows, peak hours blocked for a while. */
export function hold({ name, until }) {
  return notice({
    name,
    subject: `Peak-hour booking paused until ${dateTimeLabel(until)}`,
    lines: [
      `You missed ${RULES.NO_SHOW_HOLD_THRESHOLD} bookings in the last 30 days, so you can't book peak hours (${hoursRangeLabel(RULES.PEAK_HOURS)}) until ${dateTimeLabel(until)}.`,
      'Earlier hours are still open. Releasing a booking you can\'t use never counts as a no-show.',
    ],
    cta: { path: '/', label: 'Find a room' },
  });
}
