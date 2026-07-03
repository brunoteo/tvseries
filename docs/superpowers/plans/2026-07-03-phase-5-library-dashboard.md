# Phase 5 — Library & Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the library grid (`/library`, filterable by `watch_status`, poster progress overlays) and turn the dashboard (`/`) into the real MVP home — Continue Watching (next unseen episode per watching show, one-click mark-watched that advances) and Recently Aired (episodes across the library aired in the last ~14 days) — completing the full MVP milestone.

**Architecture:** Three new read-only library-service functions do all the aggregation: `listShows` (shows + `show_progress` for the grid), `getContinueWatching` (watching shows paired with `getNextUnseenEpisode` from Phase 2, dropping any show with nothing unseen), and `getRecentlyAired` (episodes across every show in the library within a day window, joined to their show for display). All three are plain Supabase reads that lean on existing RLS — no new Postgres functions or migrations this phase. `/library/page.tsx` and `/` (`page.tsx`) are Server Components that call these directly; the filter tabs on `/library` are plain links (`?status=`), so no client state is needed there. The dashboard's only interactive piece is the "Mark watched" button on a Continue Watching card, which follows the same Server Action + `useTransition` pattern as Phase 4's `RefreshButton`: a new `src/app/actions.ts` exports `markEpisodeWatched`, calling Phase 2's `toggleEpisodeWatched` and `revalidatePath('/')`; the Server Component re-renders with fresh `getContinueWatching` data (the card "advances" to the next episode, or disappears if the show is caught up) without any client-side list bookkeeping.

**Tech Stack:** Next.js Server Components + Server Actions + `searchParams` (`app/library/page.tsx`), existing Phase 2 library service (`getNextUnseenEpisode`, `getProgress`'s sibling `show_progress` view, `toggleEpisodeWatched`), existing Phase 3 `tmdbImageUrl`, Vitest integration tests against the local Supabase test stack (real DB, no mocks, per Phase 2/4 precedent), `next/image`.

## Global Constraints

- **Next.js is a modified build with breaking changes.** Verify APIs against `node_modules/next/dist/docs/` and via the `context7` MCP server. This phase's `searchParams` prop (`searchParams: Promise<{ [key: string]: string | string[] | undefined }>`, `await searchParams`) is confirmed against `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/page.md`.
- **Package manager is pnpm.** Use `pnpm` for every install/script.
- **Path alias:** `@/*` → `./src/*` (from `tsconfig.json`).
- **Git identity for all commits in this repo:** name `brunoteo`, email `brunoteo@hotmail.it`. Already configured locally; do not change it.
- **Single-user model:** every Supabase call goes through an authenticated client; RLS scopes all reads to `auth.uid()`. This phase adds no writes to RLS-guarded tables beyond the existing `toggleEpisodeWatched`, so no new policies or `security invoker` functions are needed.
- **Season 0 (specials):** already excluded from progress math by the `show_progress` view and from "next unseen" by `next_unseen_episode` (both Phase 2). This phase's Recently Aired list is not progress math, so it does **not** exclude season 0 — a special that aired recently still shows up.
- **Progress** is computed, never stored (per the design doc) — `listShows` reads it from the `show_progress` view, matching Phase 4's `getProgress`.
- **Testing scope, per the design doc and Phase 2/4 precedent:** the three new library-service functions (`listShows`, `getContinueWatching`, `getRecentlyAired`) are integration-tested against the real local Supabase test stack via `createTestUserClient()` (`src/lib/library/test-helpers.ts`) — no mocks. The Server Action, Client Component, and pages are integration glue — verified by running the dev server and exercising the feature in the browser, not by automated tests.

---

## File structure for this phase

- Create `src/lib/library/list-shows.ts` + `list-shows.test.ts` — `listShows()`.
- Create `src/lib/library/continue-watching.ts` + `continue-watching.test.ts` — `getContinueWatching()`.
- Create `src/lib/library/recently-aired.ts` + `recently-aired.test.ts` — `getRecentlyAired()`.
- Create `src/app/library/page.tsx` — Server Component: filter tabs + poster grid with progress overlays.
- Create `src/app/actions.ts` — Server Action: `markEpisodeWatched()`.
- Create `src/app/continue-watching-card.tsx` — Client Component: one Continue Watching card.
- Modify `src/app/page.tsx` — full dashboard: Continue Watching, Recently Aired, nav into Search/Library.

---

## Task 1: `listShows` — every show with computed progress, optionally filtered

**Files:**
- Create: `src/lib/library/list-shows.ts`
- Test: `src/lib/library/list-shows.test.ts`

**Interfaces:**
- Consumes: `Show`, `WatchStatus`, `NewShowInput` (`src/lib/library/types.ts`); `Progress` (`src/lib/library/progress.ts`); `addShow` (`src/lib/library/add-show.ts`); `setWatchStatus` (`src/lib/library/watch-status.ts`); `toggleEpisodeWatched` (`src/lib/library/watched-episodes.ts`); `createTestUserClient` (`src/lib/library/test-helpers.ts`).
- Produces: `interface ShowWithProgress { show: Show; progress: Progress }`, `listShows(supabase: SupabaseClient<Database>, status?: WatchStatus): Promise<ShowWithProgress[]>`. Consumed by Task 4's `library/page.tsx`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/library/list-shows.test.ts
import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { setWatchStatus } from './watch-status'
import { toggleEpisodeWatched } from './watched-episodes'
import { listShows } from './list-shows'
import type { NewShowInput } from './types'

const sampleShow: NewShowInput = {
  tmdbId: 700,
  name: 'List Show A',
  overview: null,
  posterPath: null,
  backdropPath: null,
  status: 'Ended',
  firstAirDate: '2020-01-01',
  genres: [],
  episodes: [
    {
      tmdbEpisodeId: 1,
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'S1E1',
      overview: null,
      airDate: '2020-01-01',
      stillPath: null,
      runtime: 30,
    },
    {
      tmdbEpisodeId: 2,
      seasonNumber: 1,
      episodeNumber: 2,
      name: 'S1E2',
      overview: null,
      airDate: '2020-01-08',
      stillPath: null,
      runtime: 30,
    },
  ],
}

describe('listShows', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns every show for the current user with computed progress', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const added = await addShow(testUser.supabase, sampleShow)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', added.id)
      .order('episode_number', { ascending: true })
    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)

    const result = await listShows(testUser.supabase)

    expect(result).toHaveLength(1)
    expect(result[0].show.name).toBe('List Show A')
    expect(result[0].progress).toEqual({ watched: 1, total: 2 })
  })

  it('filters by watch_status when provided', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const watching = await addShow(testUser.supabase, {
      ...sampleShow,
      tmdbId: 701,
    })
    const planned = await addShow(testUser.supabase, {
      ...sampleShow,
      tmdbId: 702,
    })
    await setWatchStatus(testUser.supabase, watching.id, 'watching')

    const result = await listShows(testUser.supabase, 'watching')

    expect(result).toHaveLength(1)
    expect(result[0].show.id).toBe(watching.id)
    expect(result.some((item) => item.show.id === planned.id)).toBe(false)
  })

  it('does not return another user\'s shows', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanup = async () => {
      await ownerA.cleanup()
      await ownerB.cleanup()
    }

    await addShow(ownerA.supabase, { ...sampleShow, tmdbId: 703 })

    const result = await listShows(ownerB.supabase)

    expect(result).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/lib/library/list-shows.test.ts`
Expected: FAIL — `./list-shows` has no exported member `listShows`.

- [ ] **Step 3: Write `src/lib/library/list-shows.ts`**

```ts
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Progress } from './progress'
import type { Show, WatchStatus } from './types'

export interface ShowWithProgress {
  show: Show
  progress: Progress
}

export async function listShows(
  supabase: SupabaseClient<Database>,
  status?: WatchStatus,
): Promise<ShowWithProgress[]> {
  let query = supabase
    .from('shows')
    .select('*')
    .order('added_at', { ascending: false })
  if (status) {
    query = query.eq('watch_status', status)
  }

  const { data: shows, error } = await query
  if (error) {
    throw new Error(`Failed to load shows: ${error.message}`)
  }
  if (!shows || shows.length === 0) return []

  const { data: progressRows, error: progressError } = await supabase
    .from('show_progress')
    .select('show_id, watched_episodes, total_episodes')
    .in(
      'show_id',
      shows.map((show) => show.id),
    )

  if (progressError) {
    throw new Error(`Failed to load progress: ${progressError.message}`)
  }

  const progressByShowId = new Map(
    (progressRows ?? []).map((row) => [
      row.show_id,
      { watched: row.watched_episodes ?? 0, total: row.total_episodes ?? 0 },
    ]),
  )

  return shows.map((show) => ({
    show,
    progress: progressByShowId.get(show.id) ?? { watched: 0, total: 0 },
  }))
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/lib/library/list-shows.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/list-shows.ts src/lib/library/list-shows.test.ts
git commit -m "feat: add listShows library read"
```

---

## Task 2: `getContinueWatching` — next unseen episode per watching show

**Files:**
- Create: `src/lib/library/continue-watching.ts`
- Test: `src/lib/library/continue-watching.test.ts`

**Interfaces:**
- Consumes: `getNextUnseenEpisode` (`src/lib/library/next-unseen.ts`); `Episode`, `Show`, `NewShowInput` (`src/lib/library/types.ts`); `addShow`; `setWatchStatus`; `toggleEpisodeWatched`; `createTestUserClient`.
- Produces: `interface ContinueWatchingItem { show: Show; nextEpisode: Episode }`, `getContinueWatching(supabase: SupabaseClient<Database>): Promise<ContinueWatchingItem[]>`. Consumed by Task 6's `page.tsx`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/library/continue-watching.test.ts
import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { setWatchStatus } from './watch-status'
import { toggleEpisodeWatched } from './watched-episodes'
import { getContinueWatching } from './continue-watching'
import type { NewShowInput } from './types'

const pastShow: NewShowInput = {
  tmdbId: 800,
  name: 'Continue Show',
  overview: null,
  posterPath: null,
  backdropPath: null,
  status: 'Returning Series',
  firstAirDate: '2020-01-01',
  genres: [],
  episodes: [
    {
      tmdbEpisodeId: 1,
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'S1E1',
      overview: null,
      airDate: '2020-01-01',
      stillPath: null,
      runtime: 30,
    },
    {
      tmdbEpisodeId: 2,
      seasonNumber: 1,
      episodeNumber: 2,
      name: 'S1E2',
      overview: null,
      airDate: '2020-01-08',
      stillPath: null,
      runtime: 30,
    },
  ],
}

const futureOnlyShow: NewShowInput = {
  tmdbId: 801,
  name: 'Not Aired Yet',
  overview: null,
  posterPath: null,
  backdropPath: null,
  status: 'Returning Series',
  firstAirDate: '2099-01-01',
  genres: [],
  episodes: [
    {
      tmdbEpisodeId: 3,
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'S1E1',
      overview: null,
      airDate: '2099-01-01',
      stillPath: null,
      runtime: 30,
    },
  ],
}

describe('getContinueWatching', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns the earliest unwatched aired episode for each watching show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, pastShow)
    await setWatchStatus(testUser.supabase, show.id, 'watching')

    const result = await getContinueWatching(testUser.supabase)

    expect(result).toHaveLength(1)
    expect(result[0].show.id).toBe(show.id)
    expect(result[0].nextEpisode.episode_number).toBe(1)
  })

  it('excludes shows that are not marked watching', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    await addShow(testUser.supabase, pastShow)

    const result = await getContinueWatching(testUser.supabase)

    expect(result).toHaveLength(0)
  })

  it('excludes watching shows with no unseen aired episode', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const caughtUp = await addShow(testUser.supabase, {
      ...pastShow,
      tmdbId: 802,
    })
    await setWatchStatus(testUser.supabase, caughtUp.id, 'watching')
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', caughtUp.id)
    for (const episode of episodes ?? []) {
      await toggleEpisodeWatched(testUser.supabase, episode.id, true)
    }

    const notAiredYet = await addShow(testUser.supabase, futureOnlyShow)
    await setWatchStatus(testUser.supabase, notAiredYet.id, 'watching')

    const result = await getContinueWatching(testUser.supabase)

    expect(result).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/lib/library/continue-watching.test.ts`
Expected: FAIL — `./continue-watching` has no exported member `getContinueWatching`.

- [ ] **Step 3: Write `src/lib/library/continue-watching.ts`**

```ts
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { getNextUnseenEpisode } from './next-unseen'
import type { Episode, Show } from './types'

export interface ContinueWatchingItem {
  show: Show
  nextEpisode: Episode
}

export async function getContinueWatching(
  supabase: SupabaseClient<Database>,
): Promise<ContinueWatchingItem[]> {
  const { data: shows, error } = await supabase
    .from('shows')
    .select('*')
    .eq('watch_status', 'watching')
    .order('added_at', { ascending: true })

  if (error) {
    throw new Error(`Failed to load watching shows: ${error.message}`)
  }
  if (!shows || shows.length === 0) return []

  const items = await Promise.all(
    shows.map(async (show) => {
      const nextEpisode = await getNextUnseenEpisode(supabase, show.id)
      return nextEpisode ? { show, nextEpisode } : null
    }),
  )

  return items.filter((item): item is ContinueWatchingItem => item !== null)
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/lib/library/continue-watching.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/continue-watching.ts src/lib/library/continue-watching.test.ts
git commit -m "feat: add getContinueWatching library read"
```

---

## Task 3: `getRecentlyAired` — episodes across the library aired in the last N days

**Files:**
- Create: `src/lib/library/recently-aired.ts`
- Test: `src/lib/library/recently-aired.test.ts`

**Interfaces:**
- Consumes: `Episode`, `Show`, `NewShowInput` (`src/lib/library/types.ts`); `addShow`; `createTestUserClient`.
- Produces: `interface RecentlyAiredItem { show: Show; episode: Episode }`, `getRecentlyAired(supabase: SupabaseClient<Database>, windowDays?: number): Promise<RecentlyAiredItem[]>` (`windowDays` defaults to 14). Consumed by Task 6's `page.tsx`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/library/recently-aired.test.ts
import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { getRecentlyAired } from './recently-aired'
import type { NewShowInput } from './types'

function isoDaysAgo(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString().slice(0, 10)
}

describe('getRecentlyAired', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns episodes aired within the window, most recent first', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show: NewShowInput = {
      tmdbId: 900,
      name: 'Recently Aired Show',
      overview: null,
      posterPath: null,
      backdropPath: null,
      status: 'Returning Series',
      firstAirDate: '2020-01-01',
      genres: [],
      episodes: [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Five Days Ago',
          overview: null,
          airDate: isoDaysAgo(5),
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 2,
          seasonNumber: 1,
          episodeNumber: 2,
          name: 'One Day Ago',
          overview: null,
          airDate: isoDaysAgo(1),
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 3,
          seasonNumber: 1,
          episodeNumber: 3,
          name: 'Twenty Days Ago',
          overview: null,
          airDate: isoDaysAgo(20),
          stillPath: null,
          runtime: 30,
        },
      ],
    }
    await addShow(testUser.supabase, show)

    const result = await getRecentlyAired(testUser.supabase, 14)

    expect(result.map((item) => item.episode.name)).toEqual([
      'One Day Ago',
      'Five Days Ago',
    ])
    expect(result[0].show.name).toBe('Recently Aired Show')
  })

  it('returns an empty list when nothing aired in the window', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show: NewShowInput = {
      tmdbId: 901,
      name: 'Old Show',
      overview: null,
      posterPath: null,
      backdropPath: null,
      status: 'Ended',
      firstAirDate: '2000-01-01',
      genres: [],
      episodes: [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Ancient Episode',
          overview: null,
          airDate: isoDaysAgo(400),
          stillPath: null,
          runtime: 30,
        },
      ],
    }
    await addShow(testUser.supabase, show)

    const result = await getRecentlyAired(testUser.supabase, 14)

    expect(result).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/lib/library/recently-aired.test.ts`
Expected: FAIL — `./recently-aired` has no exported member `getRecentlyAired`.

- [ ] **Step 3: Write `src/lib/library/recently-aired.ts`**

```ts
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Episode, Show } from './types'

export interface RecentlyAiredItem {
  show: Show
  episode: Episode
}

const DEFAULT_WINDOW_DAYS = 14

function isoDateDaysAgo(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString().slice(0, 10)
}

export async function getRecentlyAired(
  supabase: SupabaseClient<Database>,
  windowDays: number = DEFAULT_WINDOW_DAYS,
): Promise<RecentlyAiredItem[]> {
  const today = isoDateDaysAgo(0)
  const since = isoDateDaysAgo(windowDays)

  const { data: episodes, error } = await supabase
    .from('episodes')
    .select('*')
    .gte('air_date', since)
    .lte('air_date', today)
    .order('air_date', { ascending: false })

  if (error) {
    throw new Error(`Failed to load recently aired episodes: ${error.message}`)
  }
  if (!episodes || episodes.length === 0) return []

  const showIds = Array.from(new Set(episodes.map((episode) => episode.show_id)))
  const { data: shows, error: showsError } = await supabase
    .from('shows')
    .select('*')
    .in('id', showIds)

  if (showsError) {
    throw new Error(
      `Failed to load shows for recently aired episodes: ${showsError.message}`,
    )
  }

  const showById = new Map((shows ?? []).map((show) => [show.id, show]))

  return episodes.flatMap((episode) => {
    const show = showById.get(episode.show_id)
    return show ? [{ show, episode }] : []
  })
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/lib/library/recently-aired.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Run the full test suite to check for regressions**

Run: `pnpm test`
Expected: PASS — all Phase 2/3/4/5 tests green.

- [ ] **Step 6: Commit**

```bash
git add src/lib/library/recently-aired.ts src/lib/library/recently-aired.test.ts
git commit -m "feat: add getRecentlyAired library read"
```

---

## Task 4: Library grid page (`/library`) with filter tabs and progress overlays

**Files:**
- Create: `src/app/library/page.tsx`

**Interfaces:**
- Consumes: `listShows`, `ShowWithProgress` (Task 1); `WatchStatus` (`src/lib/library/types.ts`); `tmdbImageUrl` (`src/lib/tmdb/image.ts`, Phase 3); `createClient` (`@/lib/supabase/server`).
- Produces: the `/library` page. Nothing downstream in this phase consumes it.

- [ ] **Step 1: Write `src/app/library/page.tsx`**

```tsx
import Image from 'next/image'
import Link from 'next/link'
import { listShows } from '@/lib/library/list-shows'
import type { WatchStatus } from '@/lib/library/types'
import { createClient } from '@/lib/supabase/server'
import { tmdbImageUrl } from '@/lib/tmdb/image'

const FILTERS: { value: WatchStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan' },
  { value: 'completed', label: 'Completed' },
  { value: 'dropped', label: 'Dropped' },
]

const WATCH_STATUSES: WatchStatus[] = [
  'watching',
  'plan_to_watch',
  'completed',
  'dropped',
]

function isWatchStatus(value: string): value is WatchStatus {
  return (WATCH_STATUSES as string[]).includes(value)
}

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  const { status } = await searchParams
  const activeFilter = status && isWatchStatus(status) ? status : 'all'

  const supabase = await createClient()
  const shows = await listShows(
    supabase,
    activeFilter === 'all' ? undefined : activeFilter,
  )

  return (
    <main className="min-h-screen bg-neutral-950 p-6 text-neutral-100">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Library</h1>
          <Link
            href="/"
            className="text-sm text-neutral-400 hover:text-neutral-100"
          >
            ← Dashboard
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {FILTERS.map((filter) => (
            <Link
              key={filter.value}
              href={
                filter.value === 'all' ? '/library' : `/library?status=${filter.value}`
              }
              className={`rounded-md px-3 py-1.5 text-sm ${
                activeFilter === filter.value
                  ? 'bg-neutral-100 text-neutral-900'
                  : 'border border-neutral-700 text-neutral-100 hover:bg-neutral-800'
              }`}
            >
              {filter.label}
            </Link>
          ))}
        </div>

        {shows.length === 0 ? (
          <p className="mt-8 text-neutral-400">No shows here yet.</p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {shows.map(({ show, progress }) => {
              const posterUrl = tmdbImageUrl(show.poster_path)
              const progressPercent =
                progress.total > 0
                  ? Math.round((progress.watched / progress.total) * 100)
                  : 0

              return (
                <Link
                  key={show.id}
                  href={`/show/${show.tmdb_id}`}
                  className="flex flex-col overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900"
                >
                  <div className="relative aspect-[2/3] bg-neutral-800">
                    {posterUrl ? (
                      <Image
                        src={posterUrl}
                        alt={show.name}
                        fill
                        sizes="(max-width: 640px) 50vw, 25vw"
                        className="object-cover"
                      />
                    ) : null}
                    <div className="absolute inset-x-0 bottom-0 bg-neutral-950/80 p-2">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-700">
                        <div
                          className="h-full bg-neutral-100"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[10px] text-neutral-300">
                        {progress.watched}/{progress.total}
                      </p>
                    </div>
                  </div>
                  <p className="p-3 text-sm font-medium text-neutral-100">
                    {show.name}
                  </p>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </main>
  )
}
```

- [ ] **Step 2: Manually verify (automated tests are out of scope for pages per this phase's Global Constraints)**

Exercised end-to-end in Task 6's manual verification step.

- [ ] **Step 3: Commit**

```bash
git add src/app/library/page.tsx
git commit -m "feat: add library grid page with filters and progress overlays"
```

---

## Task 5: Dashboard Server Action and Continue Watching card

**Files:**
- Create: `src/app/actions.ts`
- Create: `src/app/continue-watching-card.tsx`

**Interfaces:**
- Consumes: `toggleEpisodeWatched` (`src/lib/library/watched-episodes.ts`, Phase 2); `createClient` (`@/lib/supabase/server`); `Episode`, `Show` (`src/lib/library/types.ts`); `tmdbImageUrl` (`src/lib/tmdb/image.ts`).
- Produces: `markEpisodeWatched(episodeId: string): Promise<void>`, `ContinueWatchingCard({ show, nextEpisode }: { show: Show; nextEpisode: Episode })`. Both consumed by Task 6's `page.tsx`.

- [ ] **Step 1: Write `src/app/actions.ts`**

```ts
'use server'

import { revalidatePath } from 'next/cache'
import { toggleEpisodeWatched } from '@/lib/library/watched-episodes'
import { createClient } from '@/lib/supabase/server'

export async function markEpisodeWatched(episodeId: string): Promise<void> {
  const supabase = await createClient()
  await toggleEpisodeWatched(supabase, episodeId, true)
  revalidatePath('/')
}
```

- [ ] **Step 2: Write `src/app/continue-watching-card.tsx`**

```tsx
'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useTransition } from 'react'
import { markEpisodeWatched } from './actions'
import type { Episode, Show } from '@/lib/library/types'
import { tmdbImageUrl } from '@/lib/tmdb/image'

export function ContinueWatchingCard({
  show,
  nextEpisode,
}: {
  show: Show
  nextEpisode: Episode
}) {
  const [isPending, startTransition] = useTransition()
  const posterUrl = tmdbImageUrl(show.poster_path)

  function handleMarkWatched() {
    startTransition(async () => {
      await markEpisodeWatched(nextEpisode.id)
    })
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900">
      <Link href={`/show/${show.tmdb_id}`} className="relative aspect-[2/3] bg-neutral-800">
        {posterUrl ? (
          <Image
            src={posterUrl}
            alt={show.name}
            fill
            sizes="(max-width: 640px) 50vw, 25vw"
            className="object-cover"
          />
        ) : null}
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <Link
          href={`/show/${show.tmdb_id}`}
          className="text-sm font-medium text-neutral-100 hover:underline"
        >
          {show.name}
        </Link>
        <p className="text-xs text-neutral-400">
          S{nextEpisode.season_number}E{nextEpisode.episode_number} ·{' '}
          {nextEpisode.name ?? 'Untitled'}
        </p>
        <button
          type="button"
          onClick={handleMarkWatched}
          disabled={isPending}
          className="mt-auto rounded-md border border-neutral-700 px-3 py-1.5 text-sm text-neutral-100 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? 'Marking…' : 'Mark watched'}
        </button>
      </div>
    </div>
  )
}
```

`markEpisodeWatched` revalidates `/` (not a per-show path, unlike Phase 4's actions) because the dashboard is keyed by episode identity, not `tmdbId` — the card has no route segment to target. After the action resolves, Next.js re-renders the dashboard Server Component with a fresh `getContinueWatching()` call: the card either shows the new next-unseen episode (same `show.id` key, updated `nextEpisode` prop) or disappears if the show is now caught up — no local list state needed in the Client Component.

- [ ] **Step 3: Manually verify (automated tests are out of scope for pages/actions per this phase's Global Constraints)**

Exercised end-to-end in Task 6's manual verification step.

- [ ] **Step 4: Commit**

```bash
git add src/app/actions.ts src/app/continue-watching-card.tsx
git commit -m "feat: add dashboard mark-watched action and continue watching card"
```

---

## Task 6: Dashboard page assembly, full test suite, verification

**Files:**
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `getContinueWatching` (Task 2); `getRecentlyAired` (Task 3); `ContinueWatchingCard` (Task 5); `createClient` (`@/lib/supabase/server`); `signOut` (`src/app/login/actions.ts`, Phase 1).
- Produces: the full `/` dashboard. Nothing downstream in this phase consumes it — it's the milestone deliverable.

- [ ] **Step 1: Rewrite `src/app/page.tsx`**

```tsx
import Link from 'next/link'
import { getContinueWatching } from '@/lib/library/continue-watching'
import { getRecentlyAired } from '@/lib/library/recently-aired'
import { createClient } from '@/lib/supabase/server'
import { ContinueWatchingCard } from './continue-watching-card'
import { signOut } from './login/actions'

export default async function Home() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [continueWatching, recentlyAired] = await Promise.all([
    getContinueWatching(supabase),
    getRecentlyAired(supabase),
  ])

  return (
    <main className="min-h-screen bg-neutral-950 p-6 text-neutral-100">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">TV Series Tracker</h1>
            <p className="mt-1 text-sm text-neutral-400">
              Signed in as {user?.email ?? 'unknown'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/search"
              className="rounded-md bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-white"
            >
              Search shows
            </Link>
            <Link
              href="/library"
              className="rounded-md border border-neutral-700 px-4 py-2 text-sm text-neutral-100 hover:bg-neutral-800"
            >
              Library
            </Link>
            <form action={signOut}>
              <button
                type="submit"
                className="rounded-md border border-neutral-700 px-4 py-2 text-sm hover:bg-neutral-800"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>

        <section className="mt-10">
          <h2 className="text-lg font-medium">Continue Watching</h2>
          {continueWatching.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-400">
              Nothing to continue — mark a show as Watching to see it here.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {continueWatching.map(({ show, nextEpisode }) => (
                <ContinueWatchingCard
                  key={show.id}
                  show={show}
                  nextEpisode={nextEpisode}
                />
              ))}
            </div>
          )}
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-medium">Recently Aired</h2>
          {recentlyAired.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-400">
              Nothing aired in the last two weeks.
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2">
              {recentlyAired.map(({ show, episode }) => (
                <li key={episode.id}>
                  <Link
                    href={`/show/${show.tmdb_id}`}
                    className="flex items-center justify-between rounded-md border border-neutral-800 bg-neutral-900 px-4 py-2 hover:bg-neutral-800"
                  >
                    <span className="text-sm text-neutral-100">
                      {show.name} · S{episode.season_number}E
                      {episode.episode_number} · {episode.name ?? 'Untitled'}
                    </span>
                    <span className="text-xs text-neutral-400">
                      {episode.air_date}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}
```

- [ ] **Step 2: Run the full test suite**

Run: `pnpm test`
Expected: PASS — no regressions from Tasks 1–3's new tests.

- [ ] **Step 3: Run typecheck and lint**

```bash
pnpm exec tsc --noEmit
pnpm lint
```

Expected: both clean.

- [ ] **Step 4: Manual end-to-end verification in the browser**

Prerequisites: local Supabase stack running (`pnpm db:start`), `TMDB_API_KEY` set in `.env.local`, Supabase project vars set in `.env.local`.

```bash
pnpm dev
```

Then, signed in as the app's one user:
1. Go to `/`. Confirm "Continue Watching" shows "Nothing to continue…" and "Recently Aired" shows "Nothing aired…" if the library is empty (or reflects existing data if not).
2. Go to `/search`, add a show with past-aired episodes, then set its status to "Watching" on its `/show/[tmdbId]` page.
3. Return to `/`. Confirm a Continue Watching card renders for that show with its earliest unwatched episode (`S{n}E{n} · title`).
4. Click "Mark watched" on the card. Confirm the button reads "Marking…" briefly, then the card either advances to show the next unseen episode or disappears (if that was the last aired-and-unwatched episode).
5. On `/show/[tmdbId]`, mark an episode with an air date in the last 14 days as watched or unwatched to control fixture data, then confirm it shows up (or not) in "Recently Aired" on `/` accordingly, with the show name and episode title, linking to `/show/[tmdbId]`.
6. Go to `/library`. Confirm every added show renders as a poster card with a progress bar overlay and `watched/total` text matching its `/show/[tmdbId]` progress bar.
7. Click each filter tab (All / Watching / Plan / Completed / Dropped). Confirm the grid updates to only that `watch_status` and the active tab is visually highlighted; confirm the URL reflects `?status=...` (or no query for "All").
8. From `/`, click "Library" — confirm it navigates to `/library`. From `/library`, click "← Dashboard" — confirm it navigates back to `/`.

- [ ] **Step 5: Commit**

```bash
git add src/app/page.tsx
git commit -m "feat: build dashboard with continue watching and recently aired"
```

---

## Self-Review Notes

- **Spec coverage:** Library grid filterable by `watch_status` (tabs: All / Watching / Plan / Completed / Dropped) ✅ Task 4. Poster overlaid with progress bar ✅ Task 4 (`listShows` + progress overlay div). Continue Watching — card per `watching` show with next unseen episode and one-click mark-watched that advances ✅ Task 2 (`getContinueWatching`), Task 5 (`ContinueWatchingCard`, `markEpisodeWatched`), Task 6 (wiring + revalidation-driven advance). Recently Aired — episodes from tracked shows aired in the last ~14 days ✅ Task 3 (`getRecentlyAired`), Task 6 (rendering). Quick entry into the full library ✅ Task 6 ("Library" link on the dashboard, and the reciprocal "← Dashboard" link on `/library`). Season 0 excluded from progress math but not from Recently Aired ✅ unchanged `show_progress` view (Task 1 reads it as-is); `getRecentlyAired` (Task 3) applies no season filter.
- **Placeholder scan:** none — every step has runnable code.
- **Type consistency:** `ShowWithProgress` (Task 1: `{ show, progress }`) matches the destructuring in Task 4's `shows.map(({ show, progress }) => ...)`. `ContinueWatchingItem` (Task 2: `{ show, nextEpisode }`) matches Task 6's `continueWatching.map(({ show, nextEpisode }) => ...)` and Task 5's `ContinueWatchingCard` props (`show: Show; nextEpisode: Episode`). `RecentlyAiredItem` (Task 3: `{ show, episode }`) matches Task 6's `recentlyAired.map(({ show, episode }) => ...)`. `markEpisodeWatched(episodeId: string)` (Task 5) is called with `nextEpisode.id` from `ContinueWatchingCard`, matching `Episode`'s `id: string` field (`src/lib/library/types.ts`, unchanged since Phase 2). `listShows`'s optional `status?: WatchStatus` parameter (Task 1) matches how Task 4's `LibraryPage` calls it: `listShows(supabase, activeFilter === 'all' ? undefined : activeFilter)`.
