// /api/waitlist (SPEC §11.4).
import { api } from './client.js';

/** @returns {Promise<{ entry: object }>} entry.position = place in line */
export const joinWaitlist = ({ roomId, date, hour }) => api.post('/waitlist', { roomId, date, hour });

/** @returns {Promise<{ now: string, entries: object[], recent: object[] }>} `now` = server time, for countdowns */
export const myWaitlist = (opts) => api.get('/waitlist/mine', opts);

/** @returns {Promise<{ booking: object }>} */
export const claimOffer = (id) => api.post(`/waitlist/${encodeURIComponent(id)}/claim`);

export const declineOffer = (id) => api.post(`/waitlist/${encodeURIComponent(id)}/decline`);

export const leaveWaitlist = (id) => api.del(`/waitlist/${encodeURIComponent(id)}`);
