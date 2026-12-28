export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || '/api'
).replace(/\/+$/, '');
const ACCESS_TOKEN_KEY = 'smart-library-access-token';

export function apiUrl(path) {
  return `${API_BASE_URL}${path}`;
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getAccessToken() {
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function setAccessToken(token) {
  window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
}

export function clearAccessToken() {
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
}

export async function apiRequest(path, options = {}) {
  const { timeoutMs = 15000, signal: callerSignal, ...fetchOptions } = options;
  const headers = new Headers(fetchOptions.headers || {});
  const token = getAccessToken();

  if (fetchOptions.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const method = (fetchOptions.method || 'GET').toUpperCase();
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const abortFromCaller = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) {
    abortFromCaller();
  } else {
    callerSignal?.addEventListener('abort', abortFromCaller, { once: true });
  }

  try {
    const response = await fetch(apiUrl(path), {
      ...fetchOptions,
      ...(fetchOptions.cache === undefined && method === 'GET'
      ? { cache: 'no-store' }
      : {}),
      headers,
      signal: controller.signal,
    });

    if (response.status === 204) return null;

    const responseText = await response.text();
    let payload = null;
    if (responseText) {
      try {
        payload = JSON.parse(responseText);
      } catch {
        throw new ApiError('The API returned an invalid response.', response.status);
      }
    }

    if (!response.ok) {
      if (response.status === 502 || response.status === 503) {
        throw new ApiError(
          'The library API is unavailable. Start the FastAPI backend and check its database configuration.',
          response.status,
        );
      }
      const detail = payload?.detail;
      const message = Array.isArray(detail)
        ? detail.map((item) => item.msg).join(', ')
        : detail || `Request failed (${response.status}).`;
      throw new ApiError(message, response.status);
    }

    return payload;
  } catch (error) {
    if (timedOut) {
      throw new ApiError(
        'The library API request timed out. Check that FastAPI and the Vite proxy use the same port, then retry.',
        408,
      );
    }
    if (error instanceof ApiError) throw error;
    if (callerSignal?.aborted) throw error;
    throw new ApiError(
      'Could not reach the library API. Check the FastAPI server and Vite proxy.',
      0,
    );
  } finally {
    clearTimeout(timeout);
    callerSignal?.removeEventListener('abort', abortFromCaller);
  }
}

export async function signIn(email, password, requiredRole) {
  const result = await apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  setAccessToken(result.access_token);
  try {
    const user = await apiRequest('/auth/me');
    if (user.role !== requiredRole) {
      throw new ApiError(
        requiredRole === 'librarian'
          ? 'This account does not have librarian access.'
          : 'This account is not a student account.',
        403,
      );
    }

    return user;
  } catch (error) {
    clearAccessToken();
    throw error;
  }
}

export async function registerAccount({
  name,
  email,
  department,
  password,
}) {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name,
      email,
      department,
      password,
    }),
  });
}

export async function updateProfile(profile) {
  return apiRequest('/auth/me', {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
}
