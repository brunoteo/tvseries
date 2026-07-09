# Stats Page — Design

**Date:** 2026-07-09
**Status:** Approved

New tab showing library-wide watching stats: totals, status breakdown, top
genres, and a 12-month activity chart.

## Current state (baseline)

- `tab-bar.tsx` — 3 tabs (Home, Library, Search), each a `Link` with inline
  SVG icon, active state via `usePathname`.
- `shows` table: `watch_status` enum, `genres text[]`, one row per show.
- `episodes` table: `runtime integer | null`, `season_number` (0 = specials).
- `watched_episodes` table: `(user_id, episode_id)` PK, `watched_at
  timestamptz`.
- `public.show_progress` view and `public.next_unseen_episode()` function
  are the existing precedent for server-side aggregation: both exclude
  season 0 specials, both `security invoker` + RLS-scoped.
- No chart library in `package.json` — all UI (tab icons, progress bars,
  cards) is hand-rolled SVG/CSS against the theme tokens in `globals.css`
  (`--color-gold`, `--color-surface-strong`, etc).
- `library/page.tsx` establishes the page shell convention: `<main
  className="flex flex-col gap-5 px-6 pt-4">`, serif `<h1>` header, muted
  subline.

## Data layer

### Migration: `public.get_library_stats()`

New SQL function, same pattern as `next_unseen_episode` (`security
invoker`, `set search_path = ''`, `stable`, revoke from `public` / grant to
`authenticated`). Returns a single `jsonb` value:

```json
{
  "total_shows": 12,
  "total_watched_episodes": 340,
  "total_watch_minutes": 8160,
  "status_breakdown": {
    "watching": 3,
    "plan_to_watch": 5,
    "completed": 3,
    "dropped": 1
  },
  "genre_breakdown": [
    { "genre": "Drama", "count": 6 },
    { "genre": "Comedy", "count": 4 }
  ],
  "monthly_activity": [
    { "month": "2025-08", "count": 12 },
    { "month": "2025-09", "count": 0 }
  ]
}
```

Rules baked into the SQL:

- `total_shows` — `count(*)` on `shows` for the current user.
- `total_watched_episodes` / `total_watch_minutes` — join
  `watched_episodes` → `episodes`, filter `season_number <> 0`, sum
  `runtime` ignoring nulls (no backfill/estimation).
- `status_breakdown` — `count(*) group by watch_status` on `shows`, all
  four enum values always present (zero-filled, not just observed ones).
- `genre_breakdown` — `unnest(shows.genres)` grouped by genre, **counted by
  distinct show** (not by episode — avoids one long-running show skewing
  the ranking), top 5 by count descending.
- `monthly_activity` — trailing 12 months including the current month,
  oldest first, keyed `YYYY-MM`, zero-filled for months with no watched
  episodes (via `generate_series`), counting `watched_episodes` joined to
  `episodes` with `season_number <> 0`, grouped by
  `date_trunc('month', watched_at)`.

Why a single SQL function instead of query-builder calls: genre breakdown
needs `unnest()` and monthly activity needs `date_trunc()` +
`generate_series()` zero-filling, neither expressible through supabase-js's
query builder. One RPC round trip keeps the page load to one query.

### `src/lib/library/stats.ts` (new)

```ts
export interface LibraryStats {
  totalShows: number
  totalWatchedEpisodes: number
  totalWatchMinutes: number
  statusBreakdown: Record<WatchStatus, number>
  genreBreakdown: { genre: string; count: number }[]
  monthlyActivity: { month: string; count: number }[]
}

export async function getLibraryStats(
  supabase: SupabaseClient<Database>,
): Promise<LibraryStats>
```

Calls `supabase.rpc('get_library_stats')`, maps the returned jsonb
(snake_case) onto the camelCase `LibraryStats` shape. No client-side
aggregation — a pure mapping step.

## Page & components

New route `src/app/stats/page.tsx`, server component, single
`getLibraryStats` call, following `library/page.tsx`'s shell.

New 4th tab in `tab-bar.tsx`: bar-chart SVG icon (same stroke style/weight
as the other three — `strokeWidth="1.7"`), appended after Search — tab
order: Home, Library, Search, Stats.

Sections, top to bottom:

1. **Header** — `<h1 className="font-serif text-[32px] text-primary">Stats</h1>`.
2. **Headline totals** — `grid grid-cols-3 gap-3`, each tile
   `bg-surface-strong rounded-2xl p-4` with a big serif number and a muted
   label: Shows / Episodes watched / Time watched. Time formatted as `"Xh
   Ym"` (e.g. `total_watch_minutes = 8160` → `"136h 0m"`); `0m` omitted
   when zero.
3. **By status** — one horizontal stacked bar (`h-2 rounded-full`
   composited from 4 segments, `bg-gold` at varying opacity per status)
   plus a legend row underneath (`label · count`) for the 4 statuses,
   omitting any with count 0 from the legend but not from the bar's
   proportions.
4. **Top genres** — ranked list (`genre_breakdown`, already capped at 5 by
   SQL), each row: label + count, with a thin bar (`bg-gold`, width % of
   the top entry's count) — same visual language as progress bars on
   Library cards.
5. **Activity (last 12 months)** — `monthly_activity`, 12 CSS bars in a
   flex row, height = `count / max(counts) * 100%` (0% renders as a hairline,
   not invisible), single-letter or 3-letter month abbreviation below each
   bar. Static, server-rendered, no tooltips/interactivity.

All server-rendered, no `'use client'` needed anywhere in this feature.

## Empty / edge states

- `total_shows === 0` → render only the header plus a single message,
  matching Library's empty-state copy style: `"Add a show to see your
  stats."`. Skip every other section.
- Shows exist, zero watched episodes → headline tiles render real zeros
  (`"0"`, `"0h"`), status breakdown and genre breakdown still render
  (meaningful even pre-watching — e.g. everything `plan_to_watch`), the
  **activity section is omitted entirely** (SQL still returns 12 zero
  rows, but the page checks `totalWatchedEpisodes === 0` and skips
  rendering that section rather than showing an all-zero chart).
- `total_watch_minutes` is null-safe by construction (SQL `sum(...)
  filter`/coalesce), no null-handling needed in the component.

## Testing

`src/lib/library/stats.test.ts` (new), following the `progress.test.ts`
pattern — real local Supabase via `createTestUserClient()`:

- Empty library → all zero/empty fields, `status_breakdown` still has all
  4 keys at 0.
- Specials excluded — a show with season-0 episodes watched: those don't
  count toward `total_watched_episodes`, `total_watch_minutes`, or
  `monthly_activity`.
- `total_watch_minutes` sums only non-null runtimes (seed one watched
  episode with `runtime: null`, assert it's excluded from the sum but
  still counted in `total_watched_episodes`).
- Genre breakdown — seed shows with overlapping genres, assert counted by
  show (not episode) and capped/ordered correctly at >5 genres.
- Monthly activity — seed `watched_at` in a past month and the current
  month, assert the gap month in between is zero-filled and the array is
  ordered oldest → newest, length 12.
- Status breakdown — seed shows across all 4 statuses, assert exact
  counts.

No component/UI tests (project has none for existing pages either); manual
browser check via the `verify` skill after implementation covers the
render + empty states.

## Out of scope

- No date-range picker / "all time" toggle — fixed trailing 12 months.
- No fun facts / streaks / records (longest show, binge day, etc.) — v2
  candidate.
- No genre breakdown weighted by episodes watched — show-count only.
- No runtime estimation/backfill for episodes missing `runtime` — nulls
  are simply excluded from the time-spent sum.
- No caching/memoization — stats computed fresh on every page load, same
  as every other page in the app.
