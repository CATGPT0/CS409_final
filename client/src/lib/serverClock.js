// The server's "now" on this device (SPEC §10). Normally the device clock; when the server's demo clock
// runs ahead, DemoClockBar stores the difference here so "opens at 2:50 PM" and "5 min ago" use server time.

let offsetMs = 0; // server time − device time

export const serverNow = () => Date.now() + offsetMs;

export function setServerOffset(ms) {
  offsetMs = Number.isFinite(ms) ? ms : 0;
}

/** Fired after the demo clock moves: pages that show time-dependent data reload. */
export const CLOCK_CHANGED = 'demo-clock:changed';
