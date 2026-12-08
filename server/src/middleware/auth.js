// Session handling (SPEC §8): JWT { sub, role } in the httpOnly cookie `openroom_token`.
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';

export const AUTH_COOKIE = 'openroom_token';
const TOKEN_TTL_SEC = 7 * 24 * 60 * 60; // 7 days

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.isProd,
  path: '/',
});

/** Signs a session token for `user` and sets it as the auth cookie. */
export function setAuthCookie(res, user) {
  const token = jwt.sign({ sub: user._id.toString(), role: user.role }, env.JWT_SECRET, {
    expiresIn: TOKEN_TTL_SEC,
  });
  res.cookie(AUTH_COOKIE, token, { ...cookieOptions(), maxAge: TOKEN_TTL_SEC * 1000 });
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE, cookieOptions());
}

/** Returns the user id from a valid cookie, or null. */
function readSession(req) {
  const token = req.cookies?.[AUTH_COOKIE];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null; // expired or tampered
  }
}

/**
 * Loads the logged-in user into `req.user` (a User document) or responds 401.
 * The role is read from the database, not the token, so role changes apply at once.
 */
export async function requireAuth(req, res, next) {
  const userId = readSession(req);
  const user = userId ? await User.findById(userId).catch(() => null) : null;
  if (!user) {
    if (req.cookies?.[AUTH_COOKIE]) clearAuthCookie(res);
    throw ApiError.unauthorized();
  }
  req.user = user;
  next();
}

/** After requireAuth: 403 EMAIL_NOT_VERIFIED until the user clicks the emailed link. */
export function requireVerified(req, _res, next) {
  if (!req.user?.emailVerified) {
    throw ApiError.forbidden(
      'Verify your email first. Check your inbox (and junk folder) for the link, or resend it from the banner.',
      'EMAIL_NOT_VERIFIED',
    );
  }
  next();
}

/** After requireAuth: 403 unless the user has one of `roles`. */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.user?.role)) throw ApiError.forbidden('This page is for library staff only.');
    next();
  };
}

/** SPEC §8: 20 requests / 15 min / IP on the credential endpoints (login, register, verify). */
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: (_req, _res, next) =>
    next(
      new ApiError(429, 'RATE_LIMITED', 'Too many attempts from this network. Please wait 15 minutes and try again.'),
    ),
});
