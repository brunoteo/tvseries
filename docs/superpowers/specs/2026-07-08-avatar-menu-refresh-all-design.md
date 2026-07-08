# Avatar menu + refresh-all-shows design

## Problem

The home page avatar button (`src/app/page.tsx`) currently does one thing:
submit-to-sign-out. There's no way to refresh TMDB data for the whole
library at once — only a per-show refresh button on each show's detail
page (`src/app/show/[tmdbId]/refresh-button.tsx`). With 200 shows in the
library, refreshing one at a time is impractical.

## Goals

- Turn the avatar into a small menu: "Refresh all shows" and "Sign out".
- Add a "refresh all shows" action that re-fetches TMDB data for every show
  in the library, reusing the existing single-show refresh logic.
- Keep the operation safe under real constraints: ~200 shows × ~4 TMDB
  calls each (show details + per-season details) is roughly 800 requests.
  Running this as a single server request risks Vercel function timeouts
  (default maxDuration, no override currently set in `vercel.json`) and an
  uncontrolled request burst against TMDB.
- Give the user visible progress and a final success/error summary, and
  let them keep navigating the app while it runs.

## Non-goals

- No scheduled/automatic refresh (cron). This is a manual, user-triggered
  action only — frequency of use is up to the user.
- No new background-job infrastructure (queue, job-status table). The
  client itself orchestrates the batch by calling the existing per-show
  server action repeatedly.
- No changes to `refreshShow` / `refreshShowFromTmdb` internals.

## Architecture

Bulk refresh is **client-driven**, not a single server request. The
client fetches a lightweight list of all shows, then loops through them
itself, calling the existing per-show `refreshShowFromTmdb(showId, tmdbId)`
server action once per show with a concurrency cap of 5. Each server
action invocation is short-lived (one show's worth of TMDB calls), so no
single request risks timing out, and capping concurrency at 5 keeps the
TMDB request rate safe regardless of library size.

Progress must survive navigation (the user should be able to start a
refresh and browse to another page while it runs), so refresh state lives
in a React context mounted at the root layout, not inside the home page
component.

### New components / modules

- **`RefreshAllProvider`** (client context, e.g.
  `src/app/refresh-all-context.tsx`) — mounted in `src/app/layout.tsx`
  wrapping `{children}`. Holds:
  - `status: 'idle' | 'running' | 'done'`
  - `total: number`, `completed: number`
  - `errors: { name: string; message: string }[]`
  - `startRefreshAll(): void` — kicks off the batch (fetches the show
    list, then runs the concurrency pool).

- **`RefreshAllBanner`** (client component) — rendered in
  `src/app/layout.tsx` alongside `<TabBar />`. Reads `RefreshAllProvider`
  context. Renders nothing when `status === 'idle'`. While `running`,
  shows a fixed-position banner: "Refreshing 47/200…". When `done`, shows
  a summary: "198/200 refreshed · 2 failed" (tap to expand failed show
  names), dismissible, and auto-dismisses after a few seconds.

- **`AvatarMenu`** (client component) — replaces the current
  `<form action={signOut}>` button in `src/app/page.tsx`. Clicking the
  avatar opens a dropdown panel anchored under it, with two rows:
  - "Refresh all shows" — closes the dropdown, calls
    `startRefreshAll()` from context.
  - "Sign out" — same `<form action={signOut}>` as today, moved inside
    the dropdown.
  Closes on outside click.

- **`getShowRefreshList()`** (new server action, e.g. in
  `src/lib/library/list-shows.ts` or a small new file) — returns
  `{ id: string; tmdbId: number; name: string }[]` for every show in the
  library regardless of watch status. Lighter than `listShows` — no
  progress join needed.

- **`revalidateLibraryViews()`** (new server action) — calls
  `revalidatePath('/')` and `revalidatePath('/library')`. Run once after
  the whole batch completes. (Per-show `revalidatePath` inside the
  existing `refreshShowFromTmdb` action already keeps individual show
  pages fresh during the batch.)

- **`runWithConcurrency<T>(items: T[], limit: number, fn: (item: T) => Promise<void>)`**
  (pure utility, e.g. `src/lib/concurrency/run-with-concurrency.ts`) —
  generic bounded-concurrency pool. Runs `fn` over `items` with at most
  `limit` in flight at once. Per-item failures are caught by the caller's
  `fn`, not thrown by the pool itself — one failing show must not stop the
  rest of the batch.

No changes to `refreshShow` (`src/lib/library/refresh-show.ts`) or
`refreshShowFromTmdb` (`src/app/show/[tmdbId]/actions.ts`).

## Data flow

1. User clicks avatar → dropdown opens.
2. User clicks "Refresh all shows" → dropdown closes.
3. Client calls `getShowRefreshList()` → gets the full show list.
4. Context sets `status: 'running'`, `total: N`, `completed: 0`,
   `errors: []`.
5. Client runs:
   ```
   runWithConcurrency(shows, 5, async (show) => {
     try {
       await refreshShowFromTmdb(show.id, show.tmdbId)
     } catch (e) {
       addError(show.name, e.message)
     } finally {
       incrementCompleted()
     }
   })
   ```
6. `RefreshAllBanner` re-renders live as `completed` increases.
7. On full completion: client calls `revalidateLibraryViews()`, context
   sets `status: 'done'` with final `completed`/`errors`.
8. Banner shows the summary, auto-dismisses after a few seconds or on
   manual close; context resets to `idle`.

Because refresh state lives in the root-layout-mounted context, it
persists across route navigation — the user can start a refresh on the
home page, navigate to `/library` or a show detail page, and the banner
keeps tracking progress.

## Error handling

- Individual show refresh failures (e.g. show removed from TMDB, network
  blip) are caught per-item inside the pool callback, recorded in
  `errors`, and do **not** stop the batch — the rest of the shows continue
  refreshing.
- The final summary surfaces the count of failures and, on request
  (tap/expand), which shows failed and why.
- If `getShowRefreshList()` itself throws (e.g. DB unreachable), the
  banner shows a single error state and no batch starts — nothing to
  retry per-item since no list was obtained.

## Testing

- `runWithConcurrency`: pure unit tests — respects the concurrency limit,
  processes all items exactly once, an item's `fn` throwing doesn't abort
  or reject the overall run (matches how the caller uses try/catch inside
  `fn`, but the pool contract itself should not surface a bug where one
  rejected task cancels the others).
- `getShowRefreshList`: integration test against the real test Supabase
  instance, following the existing pattern in
  `src/lib/library/list-shows.test.ts` (via `createTestUserClient` in
  `src/lib/library/test-helpers.ts`).
- No component/UI tests — consistent with the rest of this codebase,
  which has no existing tests for buttons/menus/pages.

## Out of scope / explicitly deferred

- Rate-limit backoff/retry on TMDB 429s — concurrency cap of 5 is judged
  sufficient given TMDB's published limits; can be revisited if it proves
  insufficient in practice.
- Persisting "last refreshed all" timestamp — not requested.
