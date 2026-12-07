/**
 * An error the API reports to the client as
 *   { error: { code, message, details } }  with HTTP `status`.
 * `message` is shown to people as-is (SPEC §12.4), so write it as a full sentence.
 */
export class ApiError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'The request is invalid.', details) {
    return new ApiError(400, 'VALIDATION_ERROR', message, details);
  }
  static unauthorized(message = 'Please log in to continue.') {
    return new ApiError(401, 'UNAUTHENTICATED', message);
  }
  static forbidden(message = 'You do not have permission to do that.', code = 'FORBIDDEN') {
    return new ApiError(403, code, message);
  }
  static notFound(message = 'Not found.', code = 'NOT_FOUND') {
    return new ApiError(404, code, message);
  }
  static conflict(code, message, details) {
    return new ApiError(409, code, message, details);
  }
  static rule(code, message, details) {
    return new ApiError(422, code, message, details);
  }
}
