# Catch-Up Prompt — Design

**Date:** 2026-07-08
**Status:** Approved

When a user marks an episode or an entire season watched but earlier
episodes in the show aren't marked watched, show a popup asking if they
want to catch up on those earlier episodes too.

## Current state (baseline)

- `SeasonsAccordion` (`src/app/show/[tmdbId]/seasons-accordion.tsx`) is a
  client component holding the show's full episode list + a local
  `watchedIds: Set<string>` mirroring DB state (initialized from
  `initialWatchedIds`, updated optimistically).
- `handleEpisodeToggle(episodeId, watched)` — flips one episode's checkbox,
  optimistic local update, then calls server action `toggleWatched`.
- `handleSeasonToggle(seasonNumber, seasonEpisodes, watched)` — "Mark all" /
  "Mark unwatched" button per season, optimistic local update for the whole
  season, then calls server action `toggleSeasonWatched`.
- Server actions (`show/[tmdbId]/actions.ts`) delegate to
  `watched-episodes.ts`: `toggleEpisodeWatched` (single upsert/delete) and
  `markSeasonWatched` (batch upsert/delete for one season), each followed by
  `reconcileWatchStatusAfterWatchChange`.
- Episode order convention already established by `groupBySeason`: seasons
  sorted ascending by `season_number` (specials = season 0 sort first),
  episodes within a season assumed pre-sorted by `episode_number`.

## Behavior

- Trigger: marking watched only (episode checkbox → watched, or season
  "Mark all"). Un-watching never triggers the popup.
- Gap = any episode ordered before the target, by `(season_number,
  episode_number)` ascending, not yet in `watchedIds`.
  - Episode toggle: "before" = the toggled episode's own position.
  - Season "Mark all": "before" = the season's first episode position, so
    only earlier *seasons* count as gaps — episodes within the season being
    marked are never treated as a "prior" gap (they're covered by the mark
    itself).
- If no gap: behave exactly as today, no popup.
- If gap exists: show popup before any mutation. Two explicit choices:
  - **Mark previous too** — marks every prior-gap episode plus the original
    target(s) watched, in one bulk operation.
  - **No, just this one** — completes only the original single/season
    action, exactly as pre-popup behavior.
- Dismiss (Esc / backdrop click / no explicit choice) = cancel entirely.
  Nothing is mutated, not even the originally-toggled episode/season. The
  checkbox/button visually reverts (no optimistic update was applied yet).

## Architecture

Gap detection runs **client-side** — `SeasonsAccordion` already holds the
full episode list and watched-state locally, so no extra fetch is needed and
the popup can appear instantly.

### `src/lib/library/catch-up.ts` (new)

```ts
function findPriorUnwatched(
  episodes: Episode[],
  watchedIds: Set<string>,
  before: { seasonNumber: number; episodeNumber: number },
): Episode[]
```

Pure function. Returns episodes ordered before `before` (by
`season_number`, then `episode_number`) that aren't in `watchedIds`. No DB
access — trivially unit-testable.

### `SeasonsAccordion` changes

New local state:

```ts
type PendingCatchUp =
  | { kind: 'episode'; episodeId: string; priorIds: string[] }
  | { kind: 'season'; seasonNumber: number; seasonEpisodeIds: string[]; priorIds: string[] }

const [pendingCatchUp, setPendingCatchUp] = useState<PendingCatchUp | null>(null)
```

`handleEpisodeToggle` / `handleSeasonToggle`: when `watched === true`, run
`findPriorUnwatched` first.
- Empty result → proceed with existing optimistic-update + server-action
  flow, unchanged.
- Non-empty result → set `pendingCatchUp`, do not touch local state or call
  any server action yet.

New `CatchUpModal` client component (rendered by `SeasonsAccordion` when
`pendingCatchUp` is set):
- Message: `"N earlier episode(s) aren't marked watched. Catch up on those too?"`
- **Mark previous too** → optimistic local update adds `priorIds` + target
  id(s) to `watchedIds`, calls new bulk server action once, clears
  `pendingCatchUp`.
- **No, just this one** → runs the exact same optimistic update + server
  action the pre-popup code would have run for just the target, clears
  `pendingCatchUp`.
- Backdrop click / Esc → clears `pendingCatchUp`, no other state change.
- Styling: reuse existing theme — `bg-surface`, `border-border-soft`, gold
  `#e7b768` for the primary ("Mark previous too") action, centered fixed
  overlay.

### Backend: `watched-episodes.ts` (new function)

```ts
export async function markEpisodesWatched(
  supabase: SupabaseClient<Database>,
  showId: string,
  episodeIds: string[],
): Promise<void>
```

Same batch-upsert pattern as existing `markSeasonWatched`
(`ignoreDuplicates: true`), followed by a single
`reconcileWatchStatusAfterWatchChange(supabase, showId)` call — not one per
episode.

### New server action (`show/[tmdbId]/actions.ts`)

```ts
export async function markEpisodesWatchedBulk(
  tmdbId: number,
  showId: string,
  episodeIds: string[],
): Promise<void>
```

Calls `markEpisodesWatched` then `revalidatePath`. Existing `toggleWatched`
/ `toggleSeasonWatched` are untouched and still used for the no-gap and
"just this one" paths.

## Testing

- `catch-up.test.ts` (new): unit tests for `findPriorUnwatched` —
  - returns empty when no gap exists
  - returns empty when all prior episodes already watched
  - season-0 (specials) ordering matches existing `groupBySeason` convention
  - season-toggle case excludes episodes within the target season itself
  - excludes already-watched episodes from the result
- `watched-episodes.test.ts` (extend): `markEpisodesWatched` — batch upsert
  behavior, `reconcileWatchStatusAfterWatchChange` called exactly once
  regardless of episode count.
- Manual browser verification of the popup interaction (via the `verify`
  skill after implementation) — modal UI/interaction isn't practically
  covered by the existing test setup.

## Out of scope

- No "don't ask again" / persistent opt-out — every qualifying gap prompts,
  every time.
- No popup on un-watching (unchecking an episode never prompts, even if it
  creates a gap relative to later watched episodes).
- No change to the reverse case (unmarking earlier episodes while later ones
  stay watched) — left exactly as today's behavior.
