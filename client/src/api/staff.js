import { api } from './client.js';

export const listStaffRooms = (opts) => api.get('/staff/rooms', opts);
export const rotateStaffRoomCode = (id) => api.post(`/staff/rooms/${encodeURIComponent(id)}/rotate-code`);
export const staffRoomQrUrl = (id) => `/api/staff/rooms/${encodeURIComponent(id)}/qr`;
