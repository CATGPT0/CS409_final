// /api/rooms (SPEC §11.2) and room check-in (SPEC §11.3).
import { api } from './client.js';

/**
 * @param {{ date?: string, floor?: number|string, minCapacity?: number|string, features?: string[], availableNow?: boolean }} filters
 * @returns {Promise<{ date, now, today, maxDate, rooms: object[] }>}
 */
export const listRooms = (filters = {}, opts) => api.get('/rooms', { ...opts, query: filters });

/** @returns {Promise<{ date, now, today, maxDate, room: object }>} */
export const getRoom = (id, date, opts) => api.get(`/rooms/${encodeURIComponent(id)}`, { ...opts, query: { date } });

/** @returns {Promise<{ booking: object, alreadyCheckedIn?: boolean }>} */
export const checkIn = (roomId, code) => api.post(`/rooms/${encodeURIComponent(roomId)}/checkin`, { code });
