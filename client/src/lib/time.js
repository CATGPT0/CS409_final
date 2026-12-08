// Date/time display helpers. Booking dates and hours are library-local (America/Chicago), so
// timestamps are always formatted in that zone, whatever the viewer's device zone is.
import { serverNow } from './serverClock.js';

export const LIBRARY_TZ = 'America/Chicago';

/** Today's date 'YYYY-MM-DD' in library time (used until the server's `today` arrives). */
export function libraryToday(now = new Date(serverNow())) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: LIBRARY_TZ }).format(now);
}

/** 'YYYY-MM-DD' + n days. */
export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Every date from `from` to `to` inclusive. */
export function dateRange(from, to) {
  const out = [];
  for (let d = from; d <= to && out.length < 60; d = addDays(d, 1)) out.push(d);
  return out;
}

const fmtDate = (dateStr, opts) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...opts }).format(new Date(`${dateStr}T12:00:00Z`));

/** 'Tue, Dec 8' */
export function dateLabel(dateStr) {
  return fmtDate(dateStr, { weekday: 'short', month: 'short', day: 'numeric' });
}

/** 'Tuesday, December 8' */
export function longDateLabel(dateStr) {
  return fmtDate(dateStr, { weekday: 'long', month: 'long', day: 'numeric' });
}

/** 'Today' / 'Tomorrow' / 'Tue, Dec 8' relative to `today`. */
export function relativeDateLabel(dateStr, today) {
  if (dateStr === today) return 'Today';
  if (dateStr === addDays(today, 1)) return 'Tomorrow';
  return dateLabel(dateStr);
}

/** 14 → '2 PM' */
export function hourLabel(hour) {
  const h = ((hour % 24) + 24) % 24;
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;
}

/** 14 → '2:00 PM' */
function hourClock(hour) {
  const [n, suffix] = hourLabel(hour).split(' ');
  return [`${n}:00`, suffix];
}

/** [14, 15] → '2:00 – 4:00 PM'; [11, 12] → '11:00 AM – 1:00 PM' */
export function hoursRangeLabel(hours) {
  if (!hours?.length) return '';
  const [s, ss] = hourClock(hours[0]);
  const [e, es] = hourClock(hours[hours.length - 1] + 1);
  return ss === es ? `${s} – ${e} ${es}` : `${s} ${ss} – ${e} ${es}`;
}

/** ISO timestamp → '1:55 PM' in library time. */
export function timeLabel(iso) {
  return new Intl.DateTimeFormat('en-US', { timeZone: LIBRARY_TZ, hour: 'numeric', minute: '2-digit' }).format(
    new Date(iso),
  );
}

/** 'Tue, Dec 8 at 1:55 PM' in library time. */
export function dateTimeLabel(iso) {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: LIBRARY_TZ,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(d);
  return `${day} at ${timeLabel(iso)}`;
}

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** ISO timestamp → 'just now' / '5 min ago' / '2 h ago' / 'Tue, Dec 8 at 1:55 PM'. */
export function timeAgo(iso, now = serverNow()) {
  const min = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.round(min / 60)} h ago`;
  return dateTimeLabel(iso);
}
