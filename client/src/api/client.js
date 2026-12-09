// fetch wrapper for the OpenRoom API (SPEC §11).
// Every failed call throws ApiError { status, code, message, details }.
// `message` is written for people: show it as-is in a toast or next to the control.

export class ApiError extends Error {
  constructor({ status = 0, code = 'UNKNOWN', message = 'Something went wrong.', details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const BASE = '/api';

function buildUrl(path, query) {
  const url = BASE + (path.startsWith('/') ? path : `/${path}`);
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    params.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

/**
 * @param {string} path      e.g. '/rooms' (without the /api prefix)
 * @param {object} [opts]
 * @param {string} [opts.method]
 * @param {object} [opts.body]   sent as JSON
 * @param {object} [opts.query]  arrays become comma lists; empty values are dropped
 * @param {AbortSignal} [opts.signal]
 * @param {boolean} [opts.notifyUnauthorized=true] whether to broadcast a 401 to AuthContext
 */
export async function request(path, { method = 'GET', body, query, signal, headers, notifyUnauthorized = true } = {}) {
  let res;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      credentials: 'include', // send the httpOnly auth cookie
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError({
      code: 'NETWORK_ERROR',
      message: 'Cannot reach OpenRoom. Check your connection and try again.',
    });
  }

  if (res.status === 204) return null;

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const e = data?.error ?? {};
    const error = new ApiError({
      status: res.status,
      code: e.code ?? `HTTP_${res.status}`,
      message:
        e.message ??
        (res.status >= 500
          ? 'The server is having trouble (it may be waking up). Please try again in a moment.'
          : 'The request failed.'),
      details: e.details,
    });
    // Let AuthContext react to an expired session without every caller handling it.
    if (res.status === 401 && notifyUnauthorized && !signal?.aborted) {
      window.dispatchEvent(new CustomEvent('api:unauthorized', { detail: error }));
    }
    throw error;
  }

  return data;
}

export const api = {
  get: (path, opts) => request(path, { ...opts, method: 'GET' }),
  post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
  put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body }),
  patch: (path, body, opts) => request(path, { ...opts, method: 'PATCH', body }),
  del: (path, opts) => request(path, { ...opts, method: 'DELETE' }),
};

export const getHealth = () => api.get('/health');
