# Free tier polish: F1, F2 and the "server waking up" notice

Date: 2026-12-12. Approved by the owner in conversation the same day.

## Intent

Finish the free tier described in `free_roadmap.md` so the manual tracker feels complete, and stop the app
from looking frozen while the Render free-tier API wakes up (30 to 40 s cold start).

The roadmap's F1 and F2 wording predates the current UI (it mentions an inline edit form and a ✕ button).
The dashboard now shows a card list, and a bottom-sheet detail modal opens on tap. Tasks are mapped onto
that UI below.

## Current state (checked in the code on 2026-12-12)

| Task                                  | State                                                                                                                            |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| F1-T01 mark as cancelled / reactivate | Done: `SubscriptionDetailModal` ghost / reactivate button                                                                        |
| F1-T02 confirm before delete          | Not done: "Delete permanently" deletes on first tap (`SubscriptionDetailModal.tsx` `onDelete`)                                   |
| F1-T03 empty state                    | Partial: text only, the donut still renders with a zero total                                                                    |
| F1-T04 currency formatting            | Done: `lib/money.ts` `formatPrice`; `DecimalCenteredPrice` in `dashboard.tsx` uses the device locale instead of the app language |
| F1-T05 persist "show cancelled"       | The toggle does not exist: cancelled subs always show in their own section                                                       |
| F2 imminent renewal banner            | Not done: only the "Next 7 days" summary card exists                                                                             |
| Server waking notice                  | Not done: `lib/api.ts` has no timeout and no slow-request signal                                                                 |

## Goals

1. **Confirm before delete.** Tapping "Delete permanently" swaps the link for an inline confirm row
   ("Delete this subscription?" with Delete and Cancel). Only Delete calls the API. No `Alert.alert`:
   it does nothing on react-native-web.
2. **Empty state.** With zero subscriptions and no category filter, hide the donut and show a short
   welcome line plus a primary button "Add my first subscription" that opens the existing add wizard.
   The wizard is not opened automatically.
3. **Show cancelled toggle.** A switch in the header of the cancelled section, "Show cancelled",
   stored in `Preferences` (`showCancelled`, default `true`, persisted by the existing AsyncStorage
   wrapper in `state/preferences.tsx`). When off, the section header stays with its count and the list
   is hidden.
4. **Price formatting consistency.** `DecimalCenteredPrice` uses the app locale (`localeTag()`), like
   `formatPrice`.
5. **Imminent renewal banner (F2).** On the dashboard, above the summary cards, a banner lists active or
   trial subscriptions whose `nextRenewalDate` is today or tomorrow (UTC dates, the field has no time),
   with name and formatted amount, e.g. "Renews today: Netflix · 13,49 €" / "Renews tomorrow: ...".
   - Dismiss button: stores `{ date, ids }` in AsyncStorage (`unsub.renewalBanner.v1`). The banner stays
     hidden on the same UTC day as long as every listed id was in the dismissed set; a new id brings it back.
   - Tapping an entry opens that subscription's detail modal (the UI has no inline cards to scroll to,
     so this replaces F2-T04's scroll and highlight).
6. **Server waking notice.** `apiFetch` reports requests in flight. When at least one request has been
   pending for 5 s, a small global notice shows "The server is waking up, this can take up to 40 seconds."
   It disappears when no slow request is left. After 60 s the request is aborted (`AbortController`) and
   throws an `ApiError` with status 0 and a translated "The server did not answer, try again" message.
7. All new strings in `en`, `fr`, `es`, `it`.

## Non-goals

- No change to the API, the database or the crons.
- No auto-retry of aborted requests.
- No push or notification change (F3 is shipped).
- No redesign of the detail modal or the add wizard.

## Anti-goals

- A delete that still happens on one tap anywhere (web included).
- A banner that comes back after being dismissed the same day with the same subscriptions.
- A waking notice that flashes on normal fast requests (hence the 5 s delay).

## Constraints

- Works on Android and on the GitHub Pages web demo (react-native-web): no `Alert` callbacks, no
  `expo-secure-store` (unsupported on web); AsyncStorage only.
- Follow existing patterns: `makeStyles(colors)` styling, `useT()` for strings, `usePrefs()` for preferences.
- CI must stay green: `format:check`, lint, typecheck, tests.

## Approaches

| Approach                                                                         | Trade-off                                                    | Decision               |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------- |
| Delete confirm with `Alert.alert`                                                | Native look, but a no-op on web                              | Rejected               |
| Inline confirm row in the modal                                                  | Works everywhere, small code                                 | **Chosen**             |
| Empty state auto-opens the wizard (roadmap wording)                              | Fast start, intrusive on first launch                        | Rejected               |
| Empty state with a primary button                                                | One extra tap, calm first screen                             | **Chosen**             |
| Banner tap scrolls and highlights a card (roadmap wording)                       | Needs refs and animation; the detail lives in a modal anyway | Rejected               |
| Banner tap opens the detail modal                                                | Reuses existing UI                                           | **Chosen**             |
| Waking notice per screen                                                         | Each screen must handle it                                   | Rejected               |
| Global slow-request signal from `apiFetch` plus one notice component at the root | One place, every call covered                                | **Chosen**             |
| Persist with `expo-secure-store`                                                 | Not on web                                                   | Rejected, AsyncStorage |

## Testing

The app has no test runner. Add vitest to `app` (dev dependency, `test: vitest run`) for pure logic only,
kept in plain `.ts` modules with no React Native import:

- `lib/renewals.ts`: `imminentRenewals(subs, now)` and `shouldShowBanner(dismissed, today, ids)`.
- `lib/slowRequests.ts`: the in-flight tracker (start, finish, 5 s threshold, listeners) with fake timers.
- `apiFetch` timeout: aborts at 60 s and throws `ApiError(0, ...)` (fetch mocked).

UI pieces (inline confirm, toggle, banner, notice) are checked by typecheck, lint and a manual run of the
web build; there is no component test setup and adding one is out of scope.

## Left to the builder

Exact copy wording in fr, es, it; banner and notice colours from the existing theme tokens; file names
of the new components.
