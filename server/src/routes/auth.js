// /api/auth (SPEC §8, §11.1)
import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '../config/env.js';
import { User, ILLINOIS_EMAIL_RE } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { validate } from '../utils/validate.js';
import { now } from '../utils/clock.js';
import { authRateLimit, clearAuthCookie, requireAuth, setAuthCookie } from '../middleware/auth.js';
import { sendMailToUser } from '../services/mailer.js';
import * as templates from '../services/emailTemplates.js';
import { attachPendingInvites } from '../services/bookingService.js';

const router = Router();

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
// Compared against when the email is unknown, so login takes the same time either way.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const emailField = z
  .string({ error: 'Enter your @illinois.edu email address.' })
  .trim()
  .toLowerCase()
  .regex(ILLINOIS_EMAIL_RE, 'Use your @illinois.edu email address.');

const registerSchema = z.object({
  name: z
    .string({ error: 'Enter your name.' })
    .trim()
    .min(1, 'Enter your name.')
    .max(80, 'Names can be at most 80 characters.'),
  email: emailField,
  password: z
    .string({ error: 'Choose a password.' })
    .min(8, 'Use at least 8 characters for your password.')
    .max(128, 'Passwords can be at most 128 characters.'),
});

const loginSchema = z.object({
  email: z.string({ error: 'Enter your email.' }).trim().toLowerCase().min(1, 'Enter your email.'),
  password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.'),
});

const verifySchema = z.object({
  token: z.string({ error: 'This verification link is incomplete.' }).trim().min(10, 'This verification link is incomplete.'),
});

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/** Creates a fresh verification token on `user` (not saved) and returns the raw token for the email. */
function issueVerifyToken(user) {
  const token = crypto.randomBytes(32).toString('base64url');
  user.verifyTokenHash = sha256(token);
  user.verifyTokenExpires = new Date(now().getTime() + VERIFY_TTL_MS);
  return token;
}

function sendVerification(user, token) {
  return sendMailToUser(user, templates.verifyEmail({ name: user.name, token }));
}

// POST /auth/register { name, email, password } → 201 { user }, sets cookie, emails a verification link
router.post('/register', authRateLimit, async (req, res) => {
  const { name, email, password } = validate(registerSchema, req.body);

  if (await User.exists({ email })) {
    throw ApiError.conflict('EMAIL_TAKEN', 'An account with this email already exists. Log in instead.');
  }

  const user = new User({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 10),
    role: env.STAFF_EMAILS.includes(email) ? 'staff' : 'student',
  });
  const token = issueVerifyToken(user);
  try {
    await user.save();
  } catch (err) {
    if (err?.code === 11000) {
      throw ApiError.conflict('EMAIL_TAKEN', 'An account with this email already exists. Log in instead.');
    }
    throw err;
  }

  await sendVerification(user, token);
  setAuthCookie(res, user);
  res.status(201).json({ user: user.toDTO() });
});

// POST /auth/login { email, password } → 200 { user }, sets cookie
router.post('/login', authRateLimit, async (req, res) => {
  const { email, password } = validate(loginSchema, req.body);
  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  setAuthCookie(res, user);
  res.json({ user: user.toDTO() });
});

// POST /auth/logout → 204
router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.status(204).end();
});

// GET /auth/me → 200 { user } or 401
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toDTO() });
});

// POST /auth/verify-email { token } → 200 { user }, sets cookie (the link may be opened on another device)
router.post('/verify-email', authRateLimit, async (req, res) => {
  const { token } = validate(verifySchema, req.body);
  const user = await User.findOneAndUpdate(
    { verifyTokenHash: sha256(token), verifyTokenExpires: { $gt: now() } },
    { $set: { emailVerified: true, verifyTokenHash: null, verifyTokenExpires: null } },
    { returnDocument: 'after' },
  );
  if (!user) {
    throw ApiError.badRequest(
      'This verification link is invalid or has expired. Log in and choose "Resend email" to get a new one.',
    );
  }
  await attachPendingInvites(user);
  setAuthCookie(res, user);
  res.json({ user: user.toDTO() });
});

// POST /auth/resend-verification → 204 (at most once a minute)
router.post('/resend-verification', requireAuth, async (req, res) => {
  const user = await User.findById(req.user._id).select('+verifyTokenExpires');
  if (user.emailVerified) {
    throw ApiError.conflict('ALREADY_VERIFIED', 'Your email is already verified.');
  }

  const lastSentAt = user.verifyTokenExpires ? user.verifyTokenExpires.getTime() - VERIFY_TTL_MS : 0;
  const waitMs = lastSentAt + RESEND_COOLDOWN_MS - now().getTime();
  if (waitMs > 0) {
    const retryAfterSec = Math.ceil(waitMs / 1000);
    throw new ApiError(429, 'RESEND_TOO_SOON', `We just sent an email. You can resend it in ${retryAfterSec} seconds.`, {
      retryAfterSec,
    });
  }

  const token = issueVerifyToken(user);
  await user.save();
  await sendVerification(user, token);
  res.status(204).end();
});

export default router;
