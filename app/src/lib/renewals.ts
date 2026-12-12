import type { Subscription } from '@/types';

export type RenewalDay = 'today' | 'tomorrow';

export type BannerDismissal = { date: string; ids: string[] };

const DAY_MS = 86_400_000;

/** UTC calendar day as YYYY-MM-DD. */
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** Active or trial subscriptions renewing today or tomorrow (UTC), today first, then by provider. */
export function imminentRenewals(
  subs: Subscription[],
  now: Date,
): { sub: Subscription; day: RenewalDay }[] {
  const today = utcDay(now);
  const tomorrow = utcDay(new Date(now.getTime() + DAY_MS));
  const result: { sub: Subscription; day: RenewalDay }[] = [];
  for (const sub of subs) {
    if (sub.status !== 'active' && sub.status !== 'trial') continue;
    if (!sub.nextRenewalDate) continue;
    const date = sub.nextRenewalDate.slice(0, 10);
    if (date === today) result.push({ sub, day: 'today' });
    else if (date === tomorrow) result.push({ sub, day: 'tomorrow' });
  }
  return result.sort((a, b) => {
    if (a.day !== b.day) return a.day === 'today' ? -1 : 1;
    return a.sub.provider.localeCompare(b.sub.provider);
  });
}

/** Show unless the same day's dismissal already covers every id. */
export function shouldShowBanner(
  dismissed: BannerDismissal | null,
  today: string,
  ids: string[],
): boolean {
  if (ids.length === 0) return false;
  if (!dismissed || dismissed.date !== today) return true;
  return ids.some((id) => !dismissed.ids.includes(id));
}

/** Parse a stored dismissal; anything that is not `{ date: string, ids: string[] }` counts as none. */
export function parseDismissal(raw: string | null): BannerDismissal | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { date, ids } = value as { date?: unknown; ids?: unknown };
    if (typeof date !== 'string') return null;
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) return null;
    return { date, ids: ids as string[] };
  } catch {
    return null;
  }
}
