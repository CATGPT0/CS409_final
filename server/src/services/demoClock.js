// Demo clock (SPEC §10). Only active when DEMO_MODE=true: staff move "now" forward so the video can
// show "no check-in → released → waitlist offer" without waiting in real time.
import { Settings } from '../models/index.js';
import { env } from '../config/env.js';
import { getOffsetMs, now, setOffsetMs } from '../utils/clock.js';
import { runFreshSweep } from '../jobs/sweep.js';

const MIN = 60 * 1000;
/** The furthest the clock may run ahead: the 14-day booking window stays meaningful. */
export const MAX_OFFSET_MS = 7 * 24 * 60 * MIN;

/** What GET /api/time and the staff panel show. */
export function timeInfo() {
  return { demoMode: env.DEMO_MODE, now: now().toISOString(), offsetMs: getOffsetMs() };
}

/**
 * Sets the offset (memory + settings document), then runs the sweep at the new time at once, so
 * releases and offers happen on the click instead of up to a minute later.
 * Moving the clock back (reset) doesn't undo what already happened: a released booking stays released.
 */
async function applyOffset(offsetMs) {
  setOffsetMs(offsetMs);
  await Settings.updateOne({ _id: 'global' }, { $set: { demoClockOffsetMs: offsetMs } }, { upsert: true });
  const sweep = await runFreshSweep();
  return { ...timeInfo(), sweep };
}

/** Moves the clock forward by `minutes`, up to MAX_OFFSET_MS ahead of real time. */
export function shiftDemoClock(minutes) {
  return applyOffset(Math.min(getOffsetMs() + minutes * MIN, MAX_OFFSET_MS));
}

/** Back to real time. */
export function resetDemoClock() {
  return applyOffset(0);
}
