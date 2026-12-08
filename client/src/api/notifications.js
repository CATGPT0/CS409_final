// /api/notifications (SPEC §11.5).
import { api } from './client.js';

/** @returns {Promise<{ items: object[], unreadCount: number }>} */
export const listNotifications = (opts) => api.get('/notifications', { ...opts, query: { limit: 15 } });

export const markRead = (id) => api.post(`/notifications/${encodeURIComponent(id)}/read`);

export const markAllRead = () => api.post('/notifications/read-all');
