import { runSweep } from '../jobs/sweep.js';

const THROTTLE_MS = 30 * 1000;
let lastStartedAt = 0;

/**
 * Runs the sweep before handling an API request, at most once every 30 s (SPEC §6).
 * The free Render instance sleeps when idle and node-cron doesn't run then; the first request
 * after waking catches up, so the page it loads already shows released rooms and offers.
 *
 * Throttled on the real clock (not clock.now()): moving the demo clock shouldn't change how often it runs.
 * A failing sweep is logged and never fails the request.
 */
export async function maybeSweep(_req, _res, next) {
  const t = Date.now();
  if (t - lastStartedAt >= THROTTLE_MS) {
    lastStartedAt = t;
    try {
      await runSweep();
    } catch (err) {
      console.error('[sweep] on-request run failed:', err);
    }
  }
  next();
}
