# Free tier polish (F1, F2, server waking notice) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the free tier: confirm before delete, a real empty state, a persisted "show cancelled" toggle, an imminent renewal banner, and a global notice while the Render API wakes up.

**Architecture:** Pure logic lives in plain `.ts` modules under `app/src/lib/` (no React Native import) and is unit-tested with vitest. UI changes reuse existing patterns (`makeStyles(colors)`, `useT()`, `usePrefs()`). `apiFetch` gains a 60 s abort and reports in-flight requests to a tiny tracker that one root component listens to.

**Tech Stack:** Expo SDK / React Native + react-native-web, expo-router, TypeScript strict, i18n-js, AsyncStorage, vitest 3 (new in `app`).

**Spec:** `docs/superpowers/specs/2026-12-12-free-tier-polish-design.md`

## Global Constraints

- Must work on Android and on react-native-web (GitHub Pages demo): no `Alert.alert` callbacks, no `expo-secure-store`; persistence through AsyncStorage only.
- Every new user-facing string goes in `app/src/lib/locales/en.ts` (source of truth) and in `fr.ts`, `es.ts`, `it.ts`.
- Delays: slow notice after **5 000 ms**; request abort after **60 000 ms**.
- Banner window: `nextRenewalDate` (UTC date, `YYYY-MM-DD...`) equal to today's or tomorrow's UTC date; statuses `active` and `trial` only.
- Banner dismissal key: `unsub.renewalBanner.v1`, value `{ date: 'YYYY-MM-DD', ids: string[] }`.
- `Preferences.showCancelled: boolean`, default `true`.
- CI stays green from the repo root: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`.
- No change to `api/`, the database or `.github/`.

## Review Focus

- A subscription with `nextRenewalDate: null` must never appear in the banner and must not throw. (Task 1 test.)
- A cancelled subscription renewing today must not appear in the banner. (Task 1 test.)
- Dismissed yesterday with the same ids: the banner shows again today. (Task 1 test.)
- Two overlapping slow requests: the notice stays until both finish, and a request that fails or aborts still clears it. (Task 2 tests.)
- A non-JSON error body (Render HTML 502 page while waking) must surface as `ApiError` with the HTTP status, not a raw `SyntaxError`. (Task 2 test.)

---

### Task 1: vitest in `app` + renewal logic

**Files:**

- Modify: `app/package.json` (devDependency `vitest` `^3.2.4`, script `"test": "vitest run"`)
- Create: `app/vitest.config.ts` (resolve alias `@` → `./src`, `test.include: ['src/**/*.test.ts']`, environment `node`)
- Create: `app/src/lib/renewals.ts`
- Test: `app/src/lib/renewals.test.ts`

**Interfaces:**

- Produces:
  - `type RenewalDay = 'today' | 'tomorrow'`
  - `imminentRenewals(subs: Subscription[], now: Date): { sub: Subscription; day: RenewalDay }[]` sorted today first, then by provider name.
  - `type BannerDismissal = { date: string; ids: string[] }`
  - `utcDay(now: Date): string` returns `YYYY-MM-DD`.
  - `shouldShowBanner(dismissed: BannerDismissal | null, today: string, ids: string[]): boolean`

- [ ] **Step 1: Install vitest**: `pnpm --filter @unsub/app add -D vitest@^3.2.4`, add the script and `vitest.config.ts`.
- [ ] **Step 2: Write the failing tests** in `renewals.test.ts` with `now = new Date('2026-12-12T15:00:00Z')`:
  - `imminentRenewals` keeps `active` renewing `2026-12-12` (day `today`) and `trial` renewing `2026-12-13T00:00:00.000Z` (day `tomorrow`).
  - excludes `cancelled` renewing `2026-12-12`, `active` renewing `2026-12-14`, `active` renewing `2026-12-11`, and `nextRenewalDate: null`.
  - order: today before tomorrow, then provider A→Z.
  - `utcDay(new Date('2026-12-12T23:30:00-02:00'))` is `'2026-12-13'`.
  - `shouldShowBanner(null, d, ['a'])` true; `shouldShowBanner({date:d, ids:['a','b']}, d, ['a'])` false; same day with new id `['a','c']` true; `{date:'2026-12-11', ids:['a']}` on `'2026-12-12'` with `['a']` true; `ids: []` always false.
- [ ] **Step 3: Run** `pnpm --filter @unsub/app test`. Expected: FAIL, module `./renewals` not found.
- [ ] **Step 4: Implement** `renewals.ts` (compare the first 10 chars of `nextRenewalDate` with `utcDay(now)` and `utcDay(now + 86 400 000 ms)`). Import `Subscription` from `@/types`.
- [ ] **Step 5: Run** `pnpm --filter @unsub/app test`. Expected: all pass. Then `pnpm test` at the root (turbo) passes.
- [ ] **Step 6: Commit** `feat(app): vitest and imminent renewal logic`.

### Task 2: slow request tracker + `apiFetch` timeout

**Files:**

- Create: `app/src/lib/slowRequests.ts`
- Modify: `app/src/lib/api.ts`
- Test: `app/src/lib/slowRequests.test.ts`, `app/src/lib/api.test.ts`

**Interfaces:**

- Produces:
  - `SLOW_AFTER_MS = 5000`, `REQUEST_TIMEOUT_MS = 60000` (exported from `slowRequests.ts`).
  - `trackRequest(): () => void` starts tracking one request and returns its `done` callback (idempotent).
  - `subscribeSlow(listener: (slow: boolean) => void): () => void` called immediately with the current value, then on every change.
  - `apiFetch` unchanged signature; on timeout throws `new ApiError(0, t('common.serverTimeout'))`.
- Consumes: `t` from `./i18n`.

- [ ] **Step 1: Write the failing tests** (`vi.useFakeTimers()`):
  - one request: listener gets `false`, then `true` after 5 000 ms, then `false` after `done()`.
  - request finished at 4 999 ms: listener never gets `true`.
  - two overlapping slow requests: stays `true` until both `done()`; calling `done()` twice does not go negative.
  - `api.test.ts` (`vi.mock('./firebase', () => ({ getFirebaseAuth: () => ({ currentUser: null }) }))`, `fetch` stubbed): a fetch that never resolves until its signal aborts rejects with `ApiError` status `0` after 60 000 ms, and the tracker is back to `false`; a `502` with body `<html>` rejects with `ApiError` status `502`; a `200` JSON body resolves.
- [ ] **Step 2: Run** `pnpm --filter @unsub/app test`. Expected: FAIL.
- [ ] **Step 3: Implement** the tracker (module-level counter of requests past 5 s plus a `Set` of listeners) and in `apiFetch`: `trackRequest()`, an `AbortController` with a 60 000 ms `setTimeout`, `try/finally` calling `done()` and `clearTimeout`, map an abort to `ApiError(0, ...)`, and parse JSON in a `try` so a non-JSON body keeps `body = text` and still throws `ApiError(res.status, ...)` when `!res.ok`. Respect a caller-provided `init.signal` by aborting ours when it aborts.
- [ ] **Step 4: Add strings**: `common.serverWaking` = "The server is waking up, this can take up to 40 seconds." and `common.serverTimeout` = "The server did not answer. Try again in a moment." in en, with fr/es/it.
- [ ] **Step 5: Run** the app tests, then `pnpm --filter @unsub/app typecheck`. Expected: pass.
- [ ] **Step 6: Commit** `feat(app): abort API calls after 60 s and track slow requests`.

### Task 3: global waking notice

**Files:**

- Create: `app/src/components/ServerWakingNotice.tsx`
- Modify: `app/app/_layout.tsx` (render it inside `PreferencesProvider`, after `<Slot />`)

**Interfaces:**

- Consumes: `subscribeSlow` (Task 2), `useT`, theme colours via the existing theme hook used by other components.

- [ ] **Step 1: Implement** `ServerWakingNotice()`: subscribes in `useEffect`, renders nothing when not slow, otherwise an absolutely positioned pill at the bottom (above safe area) with a small `ActivityIndicator` and `t('common.serverWaking')`; `pointerEvents="none"` so it never blocks taps.
- [ ] **Step 2: Verify** `pnpm --filter @unsub/app typecheck` and `pnpm --filter @unsub/app lint`. Expected: no error.
- [ ] **Step 3: Commit** `feat(app): show a notice while the API wakes up`.

### Task 4: confirm before delete

**Files:**

- Modify: `app/src/components/SubscriptionDetailModal.tsx` (around `onDelete` l.216 and the delete link l.333)

- [ ] **Step 1: Implement** a `confirmingDelete` state: the "Delete permanently" link sets it; when true, render a row with `t('detail.deleteConfirm')` ("Delete this subscription?"), a destructive button `t('detail.deleteConfirmYes')` ("Delete") that calls the existing `onDelete`, and `t('common.cancel')` (reuse if it exists, else add) that resets it. Reset `confirmingDelete` when the modal's `sub` changes or closes. Buttons disabled while `busy`.
- [ ] **Step 2: Add strings** in the four locales.
- [ ] **Step 3: Verify** typecheck and lint. Expected: no error.
- [ ] **Step 4: Commit** `feat(app): confirm before deleting a subscription`.

### Task 5: empty state + price locale

**Files:**

- Modify: `app/app/(app)/dashboard.tsx` (empty block l.351-361, donut l.276-291, `DecimalCenteredPrice` l.430-473)

- [ ] **Step 1: Implement**: when `subs.length === 0` and not loading, skip the donut and render the welcome line `t('dashboard.emptyWelcome')` ("Track your first subscription to see what you spend each month.") and a primary button `t('dashboard.emptyAddButton')` ("Add my first subscription") calling `setAdding(true)`. The filter-specific empty text (`emptyClearFilter`) is unchanged. `DecimalCenteredPrice` passes `localeTag()` instead of `undefined` to `Intl.NumberFormat`.
- [ ] **Step 2: Add strings** in the four locales.
- [ ] **Step 3: Verify** typecheck and lint.
- [ ] **Step 4: Commit** `feat(app): welcoming empty state, app locale for the donut price`.

### Task 6: show cancelled toggle

**Files:**

- Modify: `app/src/state/preferences.tsx` (`Preferences`, `DEFAULTS`, context value: `setShowCancelled(next: boolean)`)
- Modify: `app/app/(app)/dashboard.tsx` (ghosted section l.371-384)

**Interfaces:**

- Produces: `usePrefs().prefs.showCancelled: boolean` and `usePrefs().setShowCancelled(next: boolean): void`.

- [ ] **Step 1: Implement** the preference (stored values without the key load as `true` through the existing `{ ...DEFAULTS, ...stored }` merge; check that merge exists, add it if not). In the dashboard, put a `Switch` labelled `t('dashboard.showCancelled')` ("Show cancelled") in the ghosted section header; the header and count always render when `ghosted.length > 0`, the cards only when `showCancelled`.
- [ ] **Step 2: Add strings** in the four locales.
- [ ] **Step 3: Verify** typecheck and lint.
- [ ] **Step 4: Commit** `feat(app): remember whether cancelled subscriptions are shown`.

### Task 7: imminent renewal banner

**Files:**

- Create: `app/src/components/RenewalBanner.tsx`
- Modify: `app/app/(app)/dashboard.tsx` (above `summaryRow` l.317)

**Interfaces:**

- Consumes: `imminentRenewals`, `shouldShowBanner`, `utcDay`, `BannerDismissal` (Task 1); `formatPrice` from `@/lib/money`; AsyncStorage.
- Produces: `RenewalBanner(props: { subs: Subscription[]; onOpen: (id: string) => void })`.

- [ ] **Step 1: Implement**: compute items with `imminentRenewals(subs, new Date())`; load the dismissal from `unsub.renewalBanner.v1` on mount (ignore unparsable values); render nothing if `!shouldShowBanner(...)`. Each item is a pressable line `t('banner.today' | 'banner.tomorrow', { name, amount })` ("Renews today: {{name}} · {{amount}}" / "Renews tomorrow: {{name}} · {{amount}}") calling `onOpen(sub.id)`. A close button stores `{ date: utcDay(now), ids }` and hides the banner. In the dashboard, render `<RenewalBanner subs={activeSubs} onOpen={setDetailId} />` when not loading.
- [ ] **Step 2: Add strings** (`banner.today`, `banner.tomorrow`, `banner.dismiss`) in the four locales.
- [ ] **Step 3: Verify** typecheck, lint, app tests.
- [ ] **Step 4: Commit** `feat(app): banner for subscriptions renewing today or tomorrow`.

### Task 8: final checks and docs

**Files:**

- Modify: `free_roadmap.md` (tick F1-T01..T05 and F2-T01..T04, add a line under Current Focus dated 2026-12-12 explaining T02, T03 and F2-T04 were adapted to the card + modal UI)

- [ ] **Step 1: Run** from the root: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`. Expected: all pass (run `pnpm prettier --write` on changed files first if needed).
- [ ] **Step 2: Build the web bundle**: `pnpm --filter @unsub/app exec expo export --platform web --output-dir C:\Users\tomba\AppData\Local\Temp\unsub-web-check`. Expected: exit 0. Delete nothing in the repo.
- [ ] **Step 3: Commit** `docs: tick F1 and F2 in free_roadmap.md`.
