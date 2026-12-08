// Loads and validates environment variables once. Import `env` instead of reading process.env.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, '../../..');

// The .env file lives in the repo root. Real environment variables win over the file,
// so `MONGODB_URI=... npm run seed` works as documented.
dotenv.config({ path: path.join(REPO_ROOT, '.env'), quiet: true });

const str = (name, fallback = '') => (process.env[name] ?? fallback).trim();
const bool = (name, fallback = false) => {
  const v = str(name);
  return v === '' ? fallback : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
};
const list = (name) =>
  str(name)
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

const NODE_ENV = str('NODE_ENV', 'development');

export const env = {
  NODE_ENV,
  isProd: NODE_ENV === 'production',
  isTest: NODE_ENV === 'test',
  PORT: Number(str('PORT', '4000')),
  MONGODB_URI: str('MONGODB_URI'),
  // Optional, e.g. '8.8.8.8,1.1.1.1'. For machines whose DNS is 127.0.0.1 (some VPN/proxy apps):
  // Node then fails the SRV lookup of mongodb+srv:// URIs with "querySrv ECONNREFUSED".
  DNS_SERVERS: list('DNS_SERVERS'),
  JWT_SECRET: str('JWT_SECRET'),
  APP_URL: str('APP_URL', 'http://localhost:5173').replace(/\/+$/, ''),
  STAFF_EMAILS: list('STAFF_EMAILS'),
  LIBRARY_TZ: str('LIBRARY_TZ', 'America/Chicago'),

  EMAIL_PROVIDER: str('EMAIL_PROVIDER', 'console'),
  MAIL_FROM: str('MAIL_FROM'),
  MAIL_FROM_NAME: str('MAIL_FROM_NAME', 'OpenRoom'),
  SMTP_HOST: str('SMTP_HOST'),
  SMTP_PORT: Number(str('SMTP_PORT', '465')),
  SMTP_USER: str('SMTP_USER'),
  SMTP_PASS: str('SMTP_PASS'),
  BREVO_API_KEY: str('BREVO_API_KEY'),
  EMAIL_INVITES_TO_UNREGISTERED: bool('EMAIL_INVITES_TO_UNREGISTERED', false),

  DEMO_MODE: bool('DEMO_MODE', false),
};

/**
 * Throws if variables needed to run the server are missing.
 * `needs` lets scripts (e.g. seed) check only what they use.
 */
export function assertEnv(needs = ['MONGODB_URI', 'JWT_SECRET']) {
  const missing = needs.filter((k) => !env[k]);
  if (missing.length === 0) return;
  // JWT_SECRET only matters once auth exists; don't block local work on it outside production.
  if (!env.isProd && missing.length === 1 && missing[0] === 'JWT_SECRET') {
    console.warn('[env] JWT_SECRET is not set. Using an insecure development secret.');
    env.JWT_SECRET = 'dev-insecure-secret-change-me';
    return;
  }
  throw new Error(
    `Missing environment variable(s): ${missing.join(', ')}. ` +
      'Copy .env.example to .env in the repo root and fill them in.',
  );
}
