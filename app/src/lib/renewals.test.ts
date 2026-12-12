import { describe, expect, it } from 'vitest';
import type { Subscription } from '@/types';
import { imminentRenewals, parseDismissal, shouldShowBanner, utcDay } from './renewals';

const now = new Date('2026-12-12T15:00:00Z');

function sub(overrides: Partial<Subscription>): Subscription {
  return {
    id: 'id',
    provider: 'Provider',
    category: null,
    amount: 9.99,
    currency: 'EUR',
    frequency: 'monthly',
    nextRenewalDate: null,
    startedAt: null,
    confidence: 1,
    status: 'active',
    sourceDate: null,
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('imminentRenewals', () => {
  it('keeps active renewing today and trial renewing tomorrow', () => {
    const today = sub({ id: 'a', nextRenewalDate: '2026-12-12' });
    const tomorrow = sub({
      id: 'b',
      status: 'trial',
      nextRenewalDate: '2026-12-13T00:00:00.000Z',
    });
    expect(imminentRenewals([today, tomorrow], now)).toEqual([
      { sub: today, day: 'today' },
      { sub: tomorrow, day: 'tomorrow' },
    ]);
  });

  it('excludes cancelled, too late, past and missing dates', () => {
    const subs = [
      sub({ id: 'c', status: 'cancelled', nextRenewalDate: '2026-12-12' }),
      sub({ id: 'd', nextRenewalDate: '2026-12-14' }),
      sub({ id: 'e', nextRenewalDate: '2026-12-11' }),
      sub({ id: 'f', nextRenewalDate: null }),
    ];
    expect(imminentRenewals(subs, now)).toEqual([]);
  });

  it('orders today before tomorrow, then by provider', () => {
    const subs = [
      sub({ id: '1', provider: 'Zed', nextRenewalDate: '2026-12-12' }),
      sub({ id: '2', provider: 'Alpha', nextRenewalDate: '2026-12-13' }),
      sub({ id: '3', provider: 'Beta', nextRenewalDate: '2026-12-12' }),
      sub({ id: '4', provider: 'Aaa', nextRenewalDate: '2026-12-13' }),
    ];
    expect(imminentRenewals(subs, now).map((r) => r.sub.id)).toEqual(['3', '1', '4', '2']);
  });
});

describe('utcDay', () => {
  it('formats the UTC day', () => {
    expect(utcDay(new Date('2026-12-12T23:30:00-02:00'))).toBe('2026-12-13');
  });
});

describe('shouldShowBanner', () => {
  const d = '2026-12-12';

  it('shows when nothing was dismissed', () => {
    expect(shouldShowBanner(null, d, ['a'])).toBe(true);
  });

  it('hides when same day and all ids already dismissed', () => {
    expect(shouldShowBanner({ date: d, ids: ['a', 'b'] }, d, ['a'])).toBe(false);
  });

  it('shows again when a new id appears the same day', () => {
    expect(shouldShowBanner({ date: d, ids: ['a', 'b'] }, d, ['a', 'c'])).toBe(true);
  });

  it('shows again on a new day', () => {
    expect(shouldShowBanner({ date: '2026-12-11', ids: ['a'] }, d, ['a'])).toBe(true);
  });

  it('never shows with no ids', () => {
    expect(shouldShowBanner(null, d, [])).toBe(false);
    expect(shouldShowBanner({ date: '2026-12-11', ids: ['a'] }, d, [])).toBe(false);
  });
});

describe('parseDismissal', () => {
  it('parses a valid dismissal', () => {
    expect(parseDismissal('{"date":"2026-12-12","ids":["a","b"]}')).toEqual({
      date: '2026-12-12',
      ids: ['a', 'b'],
    });
  });

  it('returns null for null and invalid JSON', () => {
    expect(parseDismissal(null)).toBeNull();
    expect(parseDismissal('{nope')).toBeNull();
  });

  it('returns null for wrong shapes', () => {
    expect(parseDismissal('42')).toBeNull();
    expect(parseDismissal('null')).toBeNull();
    expect(parseDismissal('[]')).toBeNull();
    expect(parseDismissal('{"date":5,"ids":[]}')).toBeNull();
    expect(parseDismissal('{"date":"2026-12-12"}')).toBeNull();
    expect(parseDismissal('{"date":"2026-12-12","ids":"a"}')).toBeNull();
    expect(parseDismissal('{"date":"2026-12-12","ids":["a",1]}')).toBeNull();
  });
});
