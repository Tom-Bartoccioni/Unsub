import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SLOW_AFTER_MS, subscribeSlow, trackRequest } from './slowRequests';

describe('slowRequests', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('flags a request slow after 5 s and clears it on done', () => {
    const seen: boolean[] = [];
    const unsub = subscribeSlow((s) => seen.push(s));
    const done = trackRequest();
    vi.advanceTimersByTime(SLOW_AFTER_MS);
    done();
    unsub();
    expect(seen).toEqual([false, true, false]);
  });

  it('never flags a request finished before 5 s', () => {
    const seen: boolean[] = [];
    const unsub = subscribeSlow((s) => seen.push(s));
    const done = trackRequest();
    vi.advanceTimersByTime(SLOW_AFTER_MS - 1);
    done();
    vi.advanceTimersByTime(SLOW_AFTER_MS * 2);
    unsub();
    expect(seen).toEqual([false]);
  });

  it('stays slow until all slow requests finish; done is idempotent', () => {
    const seen: boolean[] = [];
    const unsub = subscribeSlow((s) => seen.push(s));
    const a = trackRequest();
    const b = trackRequest();
    vi.advanceTimersByTime(SLOW_AFTER_MS);
    a();
    a();
    expect(seen).toEqual([false, true]);
    b();
    expect(seen).toEqual([false, true, false]);
    const c = trackRequest();
    vi.advanceTimersByTime(SLOW_AFTER_MS);
    expect(seen).toEqual([false, true, false, true]);
    c();
    unsub();
  });
});
