// Human-readable times for API messages and emails, always in library time (SPEC §12.4).
import { DateTime } from 'luxon';
import { TZ, toLocal } from './clock.js';

/** 14 → '2 PM', 12 → '12 PM', 0 → '12 AM'. */
export function hourLabel(hour) {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h < 12 ? 'AM' : 'PM';
  return `${h % 12 === 0 ? 12 : h % 12} ${suffix}`;
}

/** [14, 15] → '2–4 PM', [11, 12] → '11 AM–1 PM'. */
export function hoursRangeLabel(hours) {
  const start = hours[0];
  const end = hours[hours.length - 1] + 1;
  const [s, sSuffix] = hourLabel(start).split(' ');
  const [e, eSuffix] = hourLabel(end).split(' ');
  return sSuffix === eSuffix ? `${s}–${e} ${eSuffix}` : `${s} ${sSuffix}–${e} ${eSuffix}`;
}

/** Date → '1:55 PM' in library time. */
export function timeLabel(date) {
  return toLocal(date).toFormat('h:mm a');
}

/** 'YYYY-MM-DD' → 'Tue, Dec 8'. */
export function dateLabel(dateStr) {
  return DateTime.fromISO(dateStr, { zone: TZ() }).toFormat('ccc, LLL d');
}

/** Date → 'Tue, Dec 8 at 1:55 PM' in library time. */
export function dateTimeLabel(date) {
  return toLocal(date).toFormat("ccc, LLL d 'at' h:mm a");
}
