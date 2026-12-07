import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

/** 404 for any /api route that no router handled. */
export function apiNotFound(req, _res, next) {
  next(ApiError.notFound(`No API route for ${req.method} ${req.originalUrl}.`));
}

/**
 * Turns any thrown error into the SPEC §11 error shape:
 *   { error: { code, message, details } }
 * Express 5 forwards rejected promises from async handlers here automatically.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let apiErr;

  if (err instanceof ApiError) {
    apiErr = err;
  } else if (err?.name === 'ZodError') {
    apiErr = ApiError.badRequest('Some fields are missing or invalid.', { issues: err.issues });
  } else if (err instanceof mongoose.Error.ValidationError) {
    const fields = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message]));
    apiErr = ApiError.badRequest('Some fields are missing or invalid.', { fields });
  } else if (err instanceof mongoose.Error.CastError) {
    apiErr = ApiError.badRequest(`Invalid value for ${err.path}.`);
  } else if (err?.code === 11000) {
    // Routes that expect a duplicate key (e.g. SLOT_TAKEN) should catch it and throw a specific ApiError.
    apiErr = ApiError.conflict('DUPLICATE', 'That already exists.', { keyValue: err.keyValue });
  } else if (err?.type === 'entity.parse.failed') {
    apiErr = ApiError.badRequest('The request body is not valid JSON.');
  } else if (err?.status === 429 || err?.statusCode === 429) {
    apiErr = new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please wait a moment and try again.');
  } else {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    apiErr = new ApiError(500, 'INTERNAL', 'Something went wrong on our side. Please try again.');
  }

  const body = { error: { code: apiErr.code, message: apiErr.message } };
  if (apiErr.details !== undefined) body.error.details = apiErr.details;
  if (apiErr.status === 500 && !env.isProd && err?.stack) body.error.stack = err.stack;

  res.status(apiErr.status).json(body);
}
