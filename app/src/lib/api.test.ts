import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebase', () => ({ getFirebaseAuth: () => ({ currentUser: null }) }));
vi.mock('./i18n', () => ({ t: (k: string) => k }));

import { ApiError, apiFetch } from './api';
import { REQUEST_TIMEOUT_MS, subscribeSlow } from './slowRequests';

describe('apiFetch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('aborts after 60 s with ApiError status 0 and clears the slow flag', async () => {
    vi.stubGlobal(
      'fetch',
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );
    const seen: boolean[] = [];
    const unsub = subscribeSlow((s) => seen.push(s));
    const result = apiFetch('/x').then(
      () => null,
      (e: unknown) => e,
    );
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    const err = await result;
    unsub();
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 0, message: 'common.serverTimeout' });
    expect(seen[seen.length - 1]).toBe(false);
    expect(seen).toContain(true);
  });

  it('throws ApiError with the status on a non-JSON error body', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('<html>', { status: 502 })));
    await expect(apiFetch('/x')).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
      body: '<html>',
    });
  });

  it('resolves with parsed JSON on 200', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response(JSON.stringify({ ok: 1 }), { status: 200 })),
    );
    await expect(apiFetch('/x')).resolves.toEqual({ ok: 1 });
  });
});
