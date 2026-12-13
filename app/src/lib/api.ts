import { getFirebaseAuth } from './firebase';
import { t } from './i18n';
import { REQUEST_TIMEOUT_MS, trackRequest } from './slowRequests';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Status 0 means a client-side failure (timeout): its message is already
// user-facing, so skip the "API 0:" prefix.
export function describeApiError(
  e: ApiError,
  t: (key: string, opts?: Record<string, unknown>) => string,
): string {
  if (e.status === 0) return e.message;
  return t('common.apiError', { status: e.status, message: e.message });
}

async function getIdToken(): Promise<string | null> {
  const user = getFirebaseAuth().currentUser;
  if (!user) return null;
  return user.getIdToken();
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const done = trackRequest();
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const callerSignal = init.signal;
  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) controller.abort();
    else callerSignal.addEventListener('abort', onCallerAbort);
  }

  try {
    const token = await getIdToken();
    const headers = new Headers(init.headers);
    if (init.body != null && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const res = await fetch(`${API_URL}${path}`, { ...init, headers, signal: controller.signal });
    const text = await res.text();
    let body: unknown = text || null;
    let parsed = true;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      // Non-JSON body (e.g. an HTML 502 page): keep the raw text.
      parsed = false;
    }
    if (!res.ok) {
      const message =
        typeof body === 'object' && body && 'message' in body && typeof body.message === 'string'
          ? body.message
          : `Request failed: ${res.status}`;
      throw new ApiError(res.status, message, body);
    }
    if (text && !parsed) throw new ApiError(res.status, t('common.somethingWrong'), text);
    return body as T;
  } catch (e) {
    if (timedOut) throw new ApiError(0, t('common.serverTimeout'));
    throw e;
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener('abort', onCallerAbort);
    done();
  }
}
