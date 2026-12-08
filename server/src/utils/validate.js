import { ApiError } from './ApiError.js';

/**
 * Parses `data` with a zod schema. On failure throws a 400 ApiError whose message is the first
 * issue's message (schemas set human-readable messages), with all issues in `details.fields`.
 *
 *   const body = validate(registerSchema, req.body);
 */
export function validate(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (result.success) return result.data;

  const fields = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  const first = result.error.issues[0];
  const message = first?.message && !first.message.startsWith('Invalid input')
    ? first.message
    : 'Some fields are missing or invalid.';
  throw ApiError.badRequest(message, { fields });
}
