# Stats Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Stats" tab showing library-wide totals (shows, episodes watched, time watched), a watch-status breakdown, top genres, and a trailing-12-month activity chart.

**Architecture:** A single Postgres function `get_library_stats()` (same `security invoker` / RLS-scoped pattern as `next_unseen_episode`) computes every aggregate server-side in one query and returns it as one jsonb blob, avoiding client-side aggregation and multiple round trips. `src/lib/library/stats.ts` wraps the RPC call and maps the snake_case jsonb onto a typed `LibraryStats` object. A new server component at `/stats` renders it with hand-rolled SVG/CSS bars, matching every other page's style — no chart library, no client components.

**Tech Stack:** Next.js (App Router, Server Components), Supabase (Postgres + RLS), vitest (integration tests against local Supabase), TypeScript, Tailwind v4 (theme tokens in `globals.css`).

## Global Constraints

- No RLS policy changes — `get_library_stats()` runs `security invoker`, so the existing `shows_all_own` / `episodes_all_own` / `watched_episodes_all_own` policies scope every aggregate to the caller automatically.
- Season 0 (specials) excluded from `total_watched_episodes`, `total_watch_minutes`, and `monthly_activity` — matches `show_progress` / `next_unseen_episode` convention.
- Genre breakdown counted by distinct show, not by episode; capped at top 5, ties broken alphabetically ascending.
- `total_watch_minutes` sums only non-null `runtime` — no estimation/backfill for missing values.
- No new dependencies — charts are hand-rolled SVG/CSS against the existing `--color-gold` / `--color-surface-strong` / etc. tokens in `src/app/globals.css`.
- Match existing code style exactly: no comments explaining what code does, no error handling beyond throwing on Supabase errors (consistent with every `lib/library/*.ts` file).
- `pnpm db:start` must be running locally before any test task (`.env.test.local` must be populated) — same requirement as every existing `lib/library/*.test.ts`.

---

## File Structure

- **Create** `supabase/migrations/20260709130000_add_library_stats_function.sql` — `get_library_stats()` Postgres function.
- **Regenerate** `src/lib/supabase/database.types.ts` — via `pnpm db:types`, not hand-edited.
- **Create** `src/lib/library/stats.ts` — `getLibraryStats()`, the single read path for this feature.
- **Create** `src/lib/library/stats.test.ts` — integration tests for `getLibraryStats`.
- **Modify** `src/app/tab-bar.tsx` — add the 4th "Stats" tab.
- **Create** `src/app/stats/page.tsx` — the stats page itself.

---

### Task 1: Migration + regenerated types

**Files:**
- Create: `supabase/migrations/20260709130000_add_library_stats_function.sql`
- Modify (regenerated, not hand-edited): `src/lib/supabase/database.types.ts`

**Interfaces:**
- Produces: `public.get_library_stats()` — a Postgres function taking no arguments, returning `jsonb` shaped as:
  ```json
  {
    "total_shows": number,
    "total_watched_episodes": number,
    "total_watch_minutes": number,
    "status_breakdown": { "watching": number, "plan_to_watch": number, "completed": number, "dropped": number },
    "genre_breakdown": [{ "genre": string, "count": number }],
    "monthly_activity": [{ "month": "YYYY-MM", "count": number }]
  }
  ```
  After regeneration this appears in `Database['public']['Functions']['get_library_stats']` with `Args: Record<PropertyKey, never>` and `Returns: Json`. Task 2 consumes this by name via `supabase.rpc('get_library_stats')`.

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/20260709130000_add_library_stats_function.sql

-- Aggregates every stat the /stats page needs into one jsonb payload, so
-- the page makes a single round trip. Specials (season 0) are excluded
-- from watched-episode counts, minutes, and monthly activity, matching
-- show_progress / next_unseen_episode. Genre breakdown counts distinct
-- shows, not episodes, so one long-running show can't dominate the
-- ranking; ties break alphabetically. Monthly activity is zero-filled for
-- the trailing 12 months (including the current one) via generate_series,
-- oldest first.
create or replace function public.get_library_stats()
returns jsonb
language sql
security invoker
set search_path = ''
stable
as $$
  with watched as (
    select e.runtime
    from public.watched_episodes we
    join public.episodes e on e.id = we.episode_id
    where e.season_number <> 0
  ),
  status_counts as (
    select s.value as status, count(sh.id) as count
    from unnest(enum_range(null::public.watch_status)) as s(value)
    left join public.shows sh on sh.watch_status = s.value
    group by s.value
  ),
  genre_counts as (
    select genre, count(*) as count
    from (
      select distinct sh.id, unnest(sh.genres) as genre
      from public.shows sh
    ) per_show_genre
    group by genre
    order by count desc, genre asc
    limit 5
  ),
  months as (
    select generate_series(
      date_trunc('month', now()) - interval '11 months',
      date_trunc('month', now()),
      interval '1 month'
    ) as month_start
  ),
  watched_by_month as (
    select
      we.episode_id,
      date_trunc('month', we.watched_at) as watched_month
    from public.watched_episodes we
    join public.episodes e on e.id = we.episode_id
    where e.season_number <> 0
  ),
  monthly_counts as (
    select m.month_start, count(w.episode_id) as count
    from months m
    left join watched_by_month w on w.watched_month = m.month_start
    group by m.month_start
    order by m.month_start
  )
  select jsonb_build_object(
    'total_shows', (select count(*) from public.shows),
    'total_watched_episodes', (select count(*) from watched),
    'total_watch_minutes', (select coalesce(sum(runtime), 0) from watched),
    'status_breakdown', (select jsonb_object_agg(status::text, count) from status_counts),
    'genre_breakdown', (
      select coalesce(jsonb_agg(jsonb_build_object('genre', genre, 'count', count)), '[]'::jsonb)
      from genre_counts
    ),
    'monthly_activity', (
      select coalesce(
        jsonb_agg(jsonb_build_object('month', to_char(month_start, 'YYYY-MM'), 'count', count)),
        '[]'::jsonb
      )
      from monthly_counts
    )
  );
$$;

revoke execute on function public.get_library_stats from public;
grant execute on function public.get_library_stats to authenticated;
```

- [ ] **Step 2: Apply it to the local stack**

Run: `pnpm db:reset`
Expected: migration runs with no errors; output ends with the seed/reset summary Supabase CLI normally prints.

- [ ] **Step 3: Regenerate types**

Run: `pnpm db:types`
Expected: `src/lib/supabase/database.types.ts` is rewritten; `git diff src/lib/supabase/database.types.ts` shows a new `get_library_stats: { Args: Record<PropertyKey, never>; Returns: Json }` entry under `Functions`.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260709130000_add_library_stats_function.sql src/lib/supabase/database.types.ts
git commit -m "feat: add get_library_stats Postgres function"
```

---

### Task 2: `getLibraryStats` library function

**Files:**
- Create: `src/lib/library/stats.ts`
- Test: `src/lib/library/stats.test.ts`

**Interfaces:**
- Consumes: `SupabaseClient<Database>`, `createTestUserClient()` (from `./test-helpers`), `addShow()` (from `./add-show`), `setWatchStatus()` (from `./watch-status`), `toggleEpisodeWatched()` (from `./watched-episodes`), `NewShowInput` / `WatchStatus` (from `./types`), `public.get_library_stats()` from Task 1.
- Produces:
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
  Task 4 (the page) calls this directly and reads every field above.

- [ ] **Step 1: Write the failing tests**

```ts
// src/lib/library/stats.test.ts
import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { setWatchStatus } from './watch-status'
import { toggleEpisodeWatched } from './watched-episodes'
import { getLibraryStats } from './stats'
import type { NewShowInput } from './types'

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

function showWithEpisodes(
  tmdbId: number,
  genres: string[],
  episodes: NewShowInput['episodes'],
): NewShowInput {
  return {
    tmdbId,
    name: `Stats Show ${tmdbId}`,
    overview: null,
    posterPath: null,
    backdropPath: null,
    status: 'Ended',
    firstAirDate: '2020-01-01',
    genres,
    episodes,
  }
}

describe('getLibraryStats', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns all-zero stats for an empty library', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.totalShows).toBe(0)
    expect(stats.totalWatchedEpisodes).toBe(0)
    expect(stats.totalWatchMinutes).toBe(0)
    expect(stats.statusBreakdown).toEqual({
      watching: 0,
      plan_to_watch: 0,
      completed: 0,
      dropped: 0,
    })
    expect(stats.genreBreakdown).toEqual([])
    expect(stats.monthlyActivity).toHaveLength(12)
    expect(stats.monthlyActivity.every((entry) => entry.count === 0)).toBe(true)
  })

  it('excludes season 0 specials from watched-episode count and minutes', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(
      testUser.supabase,
      showWithEpisodes(900, [], [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 0,
          episodeNumber: 1,
          name: 'Special',
          overview: null,
          airDate: '2020-01-01',
          stillPath: null,
          runtime: 10,
        },
        {
          tmdbEpisodeId: 2,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'S1E1',
          overview: null,
          airDate: '2020-02-01',
          stillPath: null,
          runtime: 30,
        },
      ]),
    )
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id, season_number')
      .eq('show_id', show.id)

    for (const episode of episodes!) {
      await toggleEpisodeWatched(testUser.supabase, episode.id, true)
    }

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.totalWatchedEpisodes).toBe(1)
    expect(stats.totalWatchMinutes).toBe(30)
  })

  it('sums only non-null runtimes but counts every watched episode', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(
      testUser.supabase,
      showWithEpisodes(901, [], [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'No runtime',
          overview: null,
          airDate: '2020-01-01',
          stillPath: null,
          runtime: null,
        },
        {
          tmdbEpisodeId: 2,
          seasonNumber: 1,
          episodeNumber: 2,
          name: 'Has runtime',
          overview: null,
          airDate: '2020-01-08',
          stillPath: null,
          runtime: 30,
        },
      ]),
    )
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)

    for (const episode of episodes!) {
      await toggleEpisodeWatched(testUser.supabase, episode.id, true)
    }

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.totalWatchedEpisodes).toBe(2)
    expect(stats.totalWatchMinutes).toBe(30)
  })

  it('counts genres by distinct show, capped at 5, ties broken alphabetically', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const genreSets = [
      ['Drama'],
      ['Drama'],
      ['Drama', 'Comedy'],
      ['Comedy'],
      ['Action'],
      ['Thriller'],
      ['Horror'],
      ['Mystery'],
    ]
    for (const [index, genres] of genreSets.entries()) {
      await addShow(testUser.supabase, showWithEpisodes(910 + index, genres, []))
    }

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.genreBreakdown).toEqual([
      { genre: 'Drama', count: 3 },
      { genre: 'Comedy', count: 2 },
      { genre: 'Action', count: 1 },
      { genre: 'Horror', count: 1 },
      { genre: 'Mystery', count: 1 },
    ])
  })

  it('zero-fills months with no activity and orders oldest to newest', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(
      testUser.supabase,
      showWithEpisodes(920, [], [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Old',
          overview: null,
          airDate: '2020-01-01',
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 2,
          seasonNumber: 1,
          episodeNumber: 2,
          name: 'Recent',
          overview: null,
          airDate: '2020-01-08',
          stillPath: null,
          runtime: 30,
        },
      ]),
    )
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
      .order('episode_number')

    const now = new Date()
    const twoMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 15, 12))
    const oneMonthAgoKey = monthKey(
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15)),
    )

    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)
    await testUser.supabase
      .from('watched_episodes')
      .update({ watched_at: twoMonthsAgo.toISOString() })
      .eq('episode_id', episodes![0].id)
    await toggleEpisodeWatched(testUser.supabase, episodes![1].id, true)

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.monthlyActivity).toHaveLength(12)
    const byMonth = new Map(stats.monthlyActivity.map((entry) => [entry.month, entry.count]))
    expect(byMonth.get(monthKey(twoMonthsAgo))).toBe(1)
    expect(byMonth.get(oneMonthAgoKey)).toBe(0)
    expect(byMonth.get(monthKey(now))).toBe(1)
    const months = stats.monthlyActivity.map((entry) => entry.month)
    expect(months).toEqual([...months].sort())
  })

  it('reports exact status breakdown counts', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const watching = await addShow(testUser.supabase, showWithEpisodes(930, [], []))
    const completed = await addShow(testUser.supabase, showWithEpisodes(931, [], []))
    const dropped = await addShow(testUser.supabase, showWithEpisodes(932, [], []))
    await addShow(testUser.supabase, showWithEpisodes(933, [], []))

    await setWatchStatus(testUser.supabase, watching.id, 'watching')
    await setWatchStatus(testUser.supabase, completed.id, 'completed')
    await setWatchStatus(testUser.supabase, dropped.id, 'dropped')

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.statusBreakdown).toEqual({
      watching: 1,
      plan_to_watch: 1,
      completed: 1,
      dropped: 1,
    })
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm db:start && pnpm test run src/lib/library/stats.test.ts`
Expected: FAIL — `Cannot find module './stats'` (or similar), since `stats.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/library/stats.ts
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { WatchStatus } from './types'

export interface LibraryStats {
  totalShows: number
  totalWatchedEpisodes: number
  totalWatchMinutes: number
  statusBreakdown: Record<WatchStatus, number>
  genreBreakdown: { genre: string; count: number }[]
  monthlyActivity: { month: string; count: number }[]
}

interface RawLibraryStats {
  total_shows: number
  total_watched_episodes: number
  total_watch_minutes: number
  status_breakdown: Record<WatchStatus, number>
  genre_breakdown: { genre: string; count: number }[]
  monthly_activity: { month: string; count: number }[]
}

export async function getLibraryStats(
  supabase: SupabaseClient<Database>,
): Promise<LibraryStats> {
  const { data, error } = await supabase.rpc('get_library_stats')

  if (error || !data) {
    throw new Error(`Failed to load library stats: ${error?.message}`)
  }

  const raw = data as unknown as RawLibraryStats

  return {
    totalShows: raw.total_shows,
    totalWatchedEpisodes: raw.total_watched_episodes,
    totalWatchMinutes: raw.total_watch_minutes,
    statusBreakdown: raw.status_breakdown,
    genreBreakdown: raw.genre_breakdown,
    monthlyActivity: raw.monthly_activity,
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test run src/lib/library/stats.test.ts`
Expected: PASS — all 6 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/stats.ts src/lib/library/stats.test.ts
git commit -m "feat: add getLibraryStats data layer"
```

---

### Task 3: Stats tab in the tab bar

**Files:**
- Modify: `src/app/tab-bar.tsx`

**Interfaces:**
- Consumes: nothing new — `TABS` array and existing `Link`/`usePathname` logic already in the file.
- Produces: a `/stats` entry in `TABS`, so Task 4's route is reachable from the nav.

- [ ] **Step 1: Add the tab**

In `src/app/tab-bar.tsx`, append a 4th entry to the `TABS` array (after the `Search` entry, before the closing `]`):

```tsx
  {
    href: '/stats',
    label: 'Stats',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <path d="M5 20V12" />
        <path d="M12 20V4" />
        <path d="M19 20V15" />
      </svg>
    ),
  },
```

- [ ] **Step 2: Typecheck and lint**

Run: `pnpm lint`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/tab-bar.tsx
git commit -m "feat: add Stats tab to tab bar"
```

---

### Task 4: Stats page

**Files:**
- Create: `src/app/stats/page.tsx`

**Interfaces:**
- Consumes: `getLibraryStats` + `LibraryStats` (from `@/lib/library/stats`, Task 2), `WatchStatus` (from `@/lib/library/types`), `createClient` (from `@/lib/supabase/server`, same pattern as `library/page.tsx`).
- Produces: the `/stats` route, reachable via the tab added in Task 3.

- [ ] **Step 1: Write the page**

```tsx
// src/app/stats/page.tsx
import { getLibraryStats } from '@/lib/library/stats'
import type { WatchStatus } from '@/lib/library/types'
import { createClient } from '@/lib/supabase/server'

const STATUS_ORDER: WatchStatus[] = ['watching', 'plan_to_watch', 'completed', 'dropped']

const STATUS_LABEL: Record<WatchStatus, string> = {
  watching: 'Watching',
  plan_to_watch: 'Plan to watch',
  completed: 'Completed',
  dropped: 'Dropped',
}

const STATUS_BAR_CLASS: Record<WatchStatus, string> = {
  watching: 'bg-gold',
  completed: 'bg-gold/75',
  plan_to_watch: 'bg-gold/50',
  dropped: 'bg-gold/25',
}

function formatWatchTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`
}

function formatMonthLabel(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleString('en-US', {
    month: 'short',
    timeZone: 'UTC',
  })
}

export default async function StatsPage() {
  const supabase = await createClient()
  const stats = await getLibraryStats(supabase)

  if (stats.totalShows === 0) {
    return (
      <main className="flex flex-col gap-5 px-6 pt-4">
        <h1 className="font-serif text-[32px] text-primary">Stats</h1>
        <p className="text-sm text-body">Add a show to see your stats.</p>
      </main>
    )
  }

  const maxGenreCount = stats.genreBreakdown[0]?.count ?? 0
  const maxMonthlyCount = Math.max(...stats.monthlyActivity.map((entry) => entry.count), 1)

  return (
    <main className="flex flex-col gap-8 px-6 pt-4">
      <h1 className="font-serif text-[32px] text-primary">Stats</h1>

      <section className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-surface-strong p-4">
          <p className="font-serif text-2xl text-primary">{stats.totalShows}</p>
          <p className="mt-0.5 text-[11px] text-muted">Shows</p>
        </div>
        <div className="rounded-2xl bg-surface-strong p-4">
          <p className="font-serif text-2xl text-primary">{stats.totalWatchedEpisodes}</p>
          <p className="mt-0.5 text-[11px] text-muted">Episodes watched</p>
        </div>
        <div className="rounded-2xl bg-surface-strong p-4">
          <p className="font-serif text-2xl text-primary">
            {formatWatchTime(stats.totalWatchMinutes)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">Time watched</p>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs tracking-[0.14em] text-muted uppercase">By status</h2>
        <div className="flex h-2 overflow-hidden rounded-full bg-border-soft">
          {STATUS_ORDER.map((status) => {
            const count = stats.statusBreakdown[status]
            const widthPercent = (count / stats.totalShows) * 100
            if (widthPercent === 0) return null
            return (
              <div
                key={status}
                className={STATUS_BAR_CLASS[status]}
                style={{ width: `${widthPercent}%` }}
              />
            )
          })}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {STATUS_ORDER.filter((status) => stats.statusBreakdown[status] > 0).map((status) => (
            <p key={status} className="text-[11px] text-muted">
              {STATUS_LABEL[status]} · {stats.statusBreakdown[status]}
            </p>
          ))}
        </div>
      </section>

      {stats.genreBreakdown.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xs tracking-[0.14em] text-muted uppercase">Top genres</h2>
          <div className="flex flex-col gap-2.5">
            {stats.genreBreakdown.map(({ genre, count }) => (
              <div key={genre} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between">
                  <p className="text-sm text-secondary">{genre}</p>
                  <p className="text-[11px] text-muted">{count}</p>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-border-soft">
                  <div
                    className="h-full rounded-full bg-gold"
                    style={{ width: `${(count / maxGenreCount) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {stats.totalWatchedEpisodes > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xs tracking-[0.14em] text-muted uppercase">
            Activity, last 12 months
          </h2>
          <div className="flex h-24 items-end gap-1.5">
            {stats.monthlyActivity.map(({ month, count }) => {
              const heightPercent =
                count === 0 ? 2 : Math.max(4, (count / maxMonthlyCount) * 100)
              return (
                <div key={month} className="flex flex-1 flex-col items-center gap-1.5">
                  <div className="flex h-full w-full items-end">
                    <div
                      className={`w-full rounded-t-sm ${count === 0 ? 'bg-gold/25' : 'bg-gold'}`}
                      style={{ height: `${heightPercent}%` }}
                    />
                  </div>
                  <p className="text-[9px] text-faint">{formatMonthLabel(month)}</p>
                </div>
              )
            })}
          </div>
        </section>
      ) : null}
    </main>
  )
}
```

- [ ] **Step 2: Typecheck and lint**

Run: `pnpm lint`
Expected: no errors.

- [ ] **Step 3: Manual check**

Run: `pnpm dev`, open `/stats`. Confirm:
- Tapping the "Stats" tab (4th icon) navigates here and highlights it gold, matching the other 3 tabs' active state.
- With an empty library (or a fresh test account), only the header and "Add a show to see your stats." render.
- With shows but zero watched episodes, the 3 headline tiles show `0`, `0`, `0h`; status and genre sections render; the activity section is absent.
- With watched episodes, all 4 sections render: headline numbers match the library's actual state, the status bar's segment widths sum to the full bar, top genres are ordered highest-count first, and the 12-month activity chart shows bars of varying height with 3-letter month labels, oldest on the left.

- [ ] **Step 4: Commit**

```bash
git add src/app/stats/page.tsx
git commit -m "feat: add stats page"
```

---

### Task 5: Full test suite + lint + build verification

**Files:** none (verification only)

- [ ] **Step 1: Run the full test suite**

Run: `pnpm test`
Expected: all tests pass, including the new `stats.test.ts`.

- [ ] **Step 2: Run lint across the whole project**

Run: `pnpm lint`
Expected: no errors.

- [ ] **Step 3: Run a production build**

Run: `pnpm build`
Expected: build succeeds with no type errors (catches any drift between the regenerated `database.types.ts` and code written before Task 1's regeneration landed).

No commit for this task — it's a verification checkpoint, not a code change.

---

## Self-Review Notes

- **Spec coverage:** SQL aggregation function (Task 1) → typed data layer (Task 2) → nav entry (Task 3) → page rendering all 4 sections + empty states (Task 4) → full verification (Task 5). Every section of `docs/superpowers/specs/2026-07-09-stats-page-design.md` (data layer, page & components, empty/edge states, testing) has a corresponding task.
- **Type consistency checked:** `LibraryStats` fields (`totalShows`, `totalWatchedEpisodes`, `totalWatchMinutes`, `statusBreakdown`, `genreBreakdown`, `monthlyActivity`) are defined once in Task 2 and consumed with the exact same names in Task 4. `WatchStatus` is imported from `./types` in both Task 2 and Task 4, not redefined. The jsonb keys produced by the SQL function in Task 1 (`total_shows`, `status_breakdown`, etc.) match the `RawLibraryStats` mapping in Task 2 field-for-field.
- **No placeholders:** every step has complete, runnable code or an exact command with an expected result.
