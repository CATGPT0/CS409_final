// The only source of "now" on the server (SPEC §6, §10). Never call `new Date()` / `Date.now()`
// for business logic; use `now()` so the demo clock can shift time.
import { DateTime } from 'luxon';
import { env } from '../config/env.js';

let offsetMs = 0;

/** Current time as a Date, shifted by the demo offset when DEMO_MODE=true. */
export function now() {
  return new Date(Date.now() + (env.DEMO_MODE ? offsetMs : 0));
}

export function getOffsetMs() {
  return env.DEMO_MODE ? offsetMs : 0;
}

/** In-memory only. Persisting to `settings.demoClockOffsetMs` is the caller's job (T3.3). */
export function setOffsetMs(ms) {
  offsetMs = Number.isFinite(ms) ? ms : 0;
}

/** Loads the persisted demo offset at startup. Safe to call when DEMO_MODE is off. */
export async function loadDemoOffset() {
  if (!env.DEMO_MODE) return;
  const { Settings } = await import('../models/Settings.js');
  const s = await Settings.getGlobal();
  setOffsetMs(s.demoClockOffsetMs ?? 0);
  if (offsetMs) console.log(`[clock] demo offset ${Math.round(offsetMs / 60000)} min`);
}

// ---- Library-local time helpers (America/Chicago) ----

export const TZ = () => env.LIBRARY_TZ;

/** `now()` as a luxon DateTime in library time. */
export function nowLocal() {
  return DateTime.fromJSDate(now(), { zone: TZ() });
}

/** Any Date → luxon DateTime in library time. */
export function toLocal(date) {
  return DateTime.fromJSDate(date, { zone: TZ() });
}

/** Today's date string 'YYYY-MM-DD' in library time. */
export function todayStr() {
  return nowLocal().toISODate();
}

/** 'YYYY-MM-DD' + local hour → UTC Date of that slot's start. */
export function slotStart(dateStr, hour) {
  const dt = DateTime.fromISO(dateStr, { zone: TZ() }).set({ hour, minute: 0, second: 0, millisecond: 0 });
  if (!dt.isValid) throw new Error(`Invalid date "${dateStr}"`);
  return dt.toJSDate();
}

/** 'YYYY-MM-DD' + local hour → UTC Date of that slot's end (start + 1 h). */
export function slotEnd(dateStr, hour) {
  return DateTime.fromJSDate(slotStart(dateStr, hour), { zone: TZ() }).plus({ hours: 1 }).toJSDate();
}

/** True for a real calendar date written as 'YYYY-MM-DD'. */
export function isValidDateStr(dateStr) {
  return typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && DateTime.fromISO(dateStr).isValid;
}

/** Start (Monday 00:00) and end (next Monday 00:00) of the week containing dateStr, as dates 'YYYY-MM-DD'. */
export function weekBounds(dateStr) {
  const d = DateTime.fromISO(dateStr, { zone: TZ() }).startOf('week'); // luxon weeks start Monday
  return { from: d.toISODate(), to: d.plus({ weeks: 1 }).toISODate() };
}

/** Adds days to a 'YYYY-MM-DD' string. */
export function addDays(dateStr, days) {
  return DateTime.fromISO(dateStr, { zone: TZ() }).plus({ days }).toISODate();
}
