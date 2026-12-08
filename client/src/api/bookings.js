// /api/bookings (SPEC §11.3).
import { api } from './client.js';

/** @returns {Promise<{ booking: object }>} */
export const createBooking = ({ roomId, date, hours, inviteNetids = [] }) =>
  api.post('/bookings', { roomId, date, hours, inviteNetids });

/** @param {'upcoming'|'history'} scope @returns {Promise<{ scope, bookings: object[] }>} */
export const myBookings = (scope = 'upcoming', opts) => api.get('/bookings/mine', { ...opts, query: { scope } });

export const getBooking = (id, opts) => api.get(`/bookings/${encodeURIComponent(id)}`, opts);

export const releaseBooking = (id) => api.post(`/bookings/${encodeURIComponent(id)}/release`);

/** The viewer's remaining quota for `date` and its week (rules panel). */
export const getQuota = (date, opts) => api.get('/bookings/quota', { ...opts, query: { date } });

/** "I'm coming": after the 30-minute reminder. @returns {Promise<{ booking: object }>} */
export const confirmBooking = (id) => api.post(`/bookings/${encodeURIComponent(id)}/confirm`);
