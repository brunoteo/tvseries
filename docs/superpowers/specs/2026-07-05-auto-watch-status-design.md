# Auto Watch Status — Design

**Date:** 2026-07-05
**Status:** Approved

Automate `shows.watch_status` transitions from watch activity and TMDB status,
so the user doesn't have to manually flip a show between plan_to_watch /
watching / completed as they watch episodes or as a show ends/returns.

## Current state (baseline)

- `shows.watch_status` enum: `plan_to_watch` (default) / `watching` /
  `completed` / `dropped`. Changed only manually today via the status
  dropdown on the show page (`updateWatchStatus` action → `setWatchStatus`).
- `shows.status` mirrors TMDB's raw status string (`Returning Series` /
  `Ended` / `Canceled`), snapshotted on add and updated on manual refresh.
  Currently unused by any logic.
- `toggleEpisodeWatched` / `markSeasonWatched` (in `watched-episodes.ts`)
  mutate the `watched_episodes` table only — they never touch `watch_status`.
- `refreshShow` re-snapshots show metadata + episodes via a Postgres RPC
  (`refresh_show_with_episodes`) — also never touches `watch_status`.
- `getProgress(supabase, showId)` already returns `{ watched, total }` from
  the `show_progress` view (specials excluded).
- Refresh is manual only (button on the show detail page). No polling/cron.

## Rules

Two pure decision functions, since the same starting state can resolve to a
different target status depending on what triggered the check:

```
reconcileAfterWatchChange(current, tmdbStatus, progress):
  dropped                    → no change            (manual-only, never auto-touched)
  allWatched && terminal     → completed
  completed && !allWatched   → watching              (user unchecked an episode)
  plan_to_watch && watched>0 → watching
  else                       → no change

reconcileAfterRefresh(current, tmdbStatus, progress):
  dropped                    → no change
  allWatched && terminal     → completed
  completed && !allWatched   → plan_to_watch         (revival: new episodes appeared)
  else                       → no change
```

- `terminal` = `tmdbStatus` is `Ended` or `Canceled` (both treated as "no more
  episodes coming").
- `allWatched` = `progress.total > 0 && progress.watched === progress.total`.
- `dropped` is permanently manual — no rule ever moves a show into or out of
  it automatically.
- Order matters: the `allWatched && terminal → completed` check runs first in
  both functions, so it wins over the other branches.

### Why two functions instead of one

Watching an episode and refreshing from TMDB can both leave a `completed`
show with `!allWatched`, but for different reasons and with different
correct outcomes:
- Un-checking an episode is a minor correction → drop back to `watching`
  (the show is still fully known, the user just un-marked progress).
- A refresh revealing new unwatched episodes is a revival → drop back to
  `plan_to_watch` (the user hasn't started the new material yet, shouldn't
  look "in progress" until they do).

## Architecture

Logic lives in the **library service** layer, per the existing project
principle ("Library service... all watch-state logic lives here"). New
module `src/lib/library/reconcile-watch-status.ts`:

- Exports the two pure functions above (unit-testable with no DB).
- Exports two orchestration wrappers:
  - `reconcileWatchStatusAfterWatchChange(supabase, showId)`
  - `reconcileWatchStatusAfterRefresh(supabase, showId)`

  Each: loads the show's current `watch_status` + `status` (TMDB status) +
  `getProgress(supabase, showId)`, runs the matching pure function, and if
  the result differs from current, calls `setWatchStatus`.

Call sites (each mutation function calls the wrapper internally, at the end,
so no caller can forget it):
- `toggleEpisodeWatched` — needs the episode's `show_id` to reconcile. It
  doesn't take `showId` as a param today; add a lookup of `episodes.show_id`
  by `episodeId` inside the function itself, so the public signature (and
  `actions.ts` call site) stays unchanged.
- `markSeasonWatched` — already has `showId`.
- `refreshShow` — already has `showId`; calls
  `reconcileWatchStatusAfterRefresh` after the RPC + fetch, using the
  post-refresh `status`/progress.

No schema or migration change: `watch_status` enum and `shows.status` column
already exist and already hold everything the rules need.

## Testing

Unit tests on the two pure functions cover all meaningful state × trigger
combinations:
- `dropped` never changes under either function, regardless of progress/status.
- `plan_to_watch` → `watching` once `watched > 0` (watch-change only).
- `watching` stays `watching` while not all-watched.
- `completed` + un-watch → `watching` (watch-change), → `plan_to_watch`
  (refresh).
- All-watched + `Ended` → `completed` from any non-dropped starting status.
- All-watched + `Canceled` → `completed` (canceled treated as terminal).
- All-watched + `Returning Series` → no change (still ongoing, just caught up).
- `total === 0` never counts as all-watched.

Integration coverage (existing test-schema pattern) for the wrapper functions
verifying they read progress/status correctly and call `setWatchStatus` only
when the pure function says to change.

## Out of scope

- No notification/badge UI for "new episodes available" — the status flip to
  `plan_to_watch` on refresh is the only signal, matching existing
  "Explicitly out of MVP scope: push/browser notifications" from the base
  design.
- No scheduled/background TMDB polling — refresh stays manual-button-only.
- `dropped` remains permanently manual; no auto-revival path for it.
