// /api/auth (SPEC §11.1). Each call resolves to the response body.
import { api } from './client.js';

export const me = (opts) => api.get('/auth/me', opts);
export const login = (email, password) => api.post('/auth/login', { email, password });
export const register = ({ name, email, password }) => api.post('/auth/register', { name, email, password });
export const logout = () => api.post('/auth/logout');
export const verifyEmail = (token) => api.post('/auth/verify-email', { token });
export const resendVerification = () => api.post('/auth/resend-verification');
