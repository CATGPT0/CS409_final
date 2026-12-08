// Demo clock (SPEC §10, §11.6). Both return 404 (code DEMO_MODE_OFF) unless the server runs with DEMO_MODE=true.
import { api } from './client.js';

/** @returns {Promise<{ demoMode: boolean, now: string, offsetMs: number }>} */
export const getServerTime = (opts) => api.get('/time', opts);

/**
 * Staff only. Moves the clock forward and runs the sweep at the new time.
 * @param {{ addMinutes: number } | { reset: true }} change
 * @returns {Promise<{ demoMode: boolean, now: string, offsetMs: number, sweep: Record<string, number> }>}
 */
export const moveDemoClock = (change) => api.post('/staff/demo-clock', change);
