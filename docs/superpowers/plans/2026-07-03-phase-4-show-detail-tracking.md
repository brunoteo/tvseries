# Phase 4 — Show Detail & Tracking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the show detail page (`/show/[tmdbId]`) — backdrop hero, progress bar, watch-status selector, seasons accordion with per-episode and per-season watched toggles, and a "Refresh from TMDB" button — so a user can track a show end to end.

**Architecture:** The page is a Server Component that reads the show, its episodes, watched-episode ids, and progress directly from Supabase via three Phase 2/Phase 4 library-service reads (`getShowByTmdbId`, `getWatchedEpisodeIds`, `getProgress`) — no new Route Handler needed, since this is a read, not a debounced client-driven search. All writes (status change, episode toggle, season toggle, refresh) go through Server Actions in `src/app/show/[tmdbId]/actions.ts`, each thin wrapper calling one Phase 2 library-service write function (or, for refresh, the new `refreshShow`) and then `revalidatePath`. The refresh flow reuses Phase 3's TMDB client (`getShowDetails`, `getSeasonDetails`) and mapping function (`buildNewShowInput`) unchanged — only the library-service call differs (`refreshShow` upserts into an existing show instead of `addShow` inserting a new one). A new Postgres function, `refresh_show_with_episodes`, does the upsert atomically and matches episodes on `(show_id, season_number, episode_number)` so existing episode rows — and therefore their `watched_episodes` rows — are never recreated, only updated in place. Three Client Components (`status-select.tsx`, `refresh-button.tsx`, `seasons-accordion.tsx`) hold the page's interactive state; each optimistically updates its own local state before/alongside calling its Server Action, the same `useTransition` pattern Phase 3's `search-form.tsx` established.

**Tech Stack:** Next.js Server Components + Server Actions + dynamic route segments (`app/show/[tmdbId]/page.tsx`), Supabase Postgres function (`plpgsql`, `on conflict ... do update`), existing Phase 2 library service, existing Phase 3 TMDB client, Vitest integration tests against the local Supabase test stack (per Phase 2's pattern — real DB, no mocks), `next/image`.

## Global Constraints

- **Next.js is a modified build with breaking changes.** Verify APIs against `node_modules/next/dist/docs/` and via the `context7` MCP server. This phase's dynamic route (`params: Promise<{ tmdbId: string }>`, `await params`) and `notFound()` are confirmed against `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.md` and `04-functions/not-found.md` during planning.
- **Package manager is pnpm.** Use `pnpm` for every install/script.
- **Path alias:** `@/*` → `./src/*` (from `tsconfig.json`).
- **Git identity for all commits in this repo:** name `brunoteo`, email `brunoteo@hotmail.it`. Already configured locally; do not change it.
- **TMDB calls happen server-side only.** Only `src/lib/tmdb/client.ts` and server-only files (Server Actions, Server Components) import it — never a Client Component.
- **Single-user model:** every Supabase call goes through an authenticated client; RLS scopes all reads/writes to `auth.uid()`. New writes (`refresh_show_with_episodes`) must run `security invoker` with `set search_path = ''`, matching the existing `add_show_with_episodes` / `next_unseen_episode` functions in `supabase/migrations/20260702173247_create_library_schema.sql`.
- **Refresh must never lose watch progress.** Per the design doc: "`watched_episodes` untouched (they key off episode identity, so re-snapshotting never loses progress)." The refresh Postgres function upserts episodes by `(show_id, season_number, episode_number)` — existing rows are updated, never deleted and reinserted — so their `id` (and any `watched_episodes` row referencing it) survives a refresh unchanged.
- **Season 0 (specials):** stored and shown in the accordion like any other season, but excluded from progress math — already enforced by the `show_progress` view and `next_unseen_episode` function from Phase 2; this phase does not change that.
- **Testing scope, per the design doc and Phase 2's precedent:** library-service functions (`getShowByTmdbId`, `getWatchedEpisodeIds`, `refreshShow`) are integration-tested against the real local Supabase test stack via `createTestUserClient()` (`src/lib/library/test-helpers.ts`) — no mocks. Server Actions, Client Components, and the page itself are integration glue (consistent with Phase 1's `login`/`actions.ts` and Phase 3's Route Handler/Server Action/page) — verified by running the dev server and exercising the feature in the browser, not by automated tests.

---

## File structure for this phase

- Create `supabase/migrations/20260703150000_add_refresh_show_function.sql` — `refresh_show_with_episodes` Postgres function.
- Modify `src/lib/supabase/database.types.ts` — regenerated to include the new RPC function's types.
- Create `src/lib/library/get-show.ts` + `get-show.test.ts` — `getShowByTmdbId()`.
- Modify `src/lib/library/watched-episodes.ts` + `watched-episodes.test.ts` — add `getWatchedEpisodeIds()`.
- Create `src/lib/library/refresh-show.ts` + `refresh-show.test.ts` — `refreshShow()`.
- Create `src/app/show/[tmdbId]/actions.ts` — `updateWatchStatus()`, `toggleWatched()`, `toggleSeasonWatched()`, `refreshShowFromTmdb()`.
- Create `src/app/show/[tmdbId]/status-select.tsx` — Client Component: watch-status `<select>`.
- Create `src/app/show/[tmdbId]/refresh-button.tsx` — Client Component: "Refresh from TMDB" button.
- Create `src/app/show/[tmdbId]/seasons-accordion.tsx` — Client Component: seasons accordion with episode/season watched toggles.
- Create `src/app/show/[tmdbId]/page.tsx` — Server Component: fetches show/episodes/progress, renders the hero + composes the above.
- Modify `src/app/search/search-form.tsx` — link already-added results to `/show/[tmdbId]`.

---

## Task 1: Migration — `refresh_show_with_episodes` Postgres function

**Files:**
- Create: `supabase/migrations/20260703150000_add_refresh_show_function.sql`
- Modify: `src/lib/supabase/database.types.ts` (regenerated, not hand-edited)

**Interfaces:**
- Consumes: the `shows` / `episodes` schema and the `(show_id, season_number, episode_number)` unique constraint on `episodes`, both from Phase 2's migration.
- Produces: Postgres function `refresh_show_with_episodes(p_show_id uuid, p_name text, p_overview text, p_poster_path text, p_backdrop_path text, p_status text, p_first_air_date date, p_genres text[], p_episodes jsonb) returns uuid`, callable via `supabase.rpc('refresh_show_with_episodes', {...})`. Consumed by Task 4's `refreshShow`.

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/20260703150000_add_refresh_show_function.sql

-- Refreshes a show's metadata and upserts its episode list from a fresh
-- TMDB snapshot. Existing episodes are matched by (show_id, season_number,
-- episode_number) and updated in place, so their id — and therefore any
-- watched_episodes row referencing it — is preserved across a refresh.
create or replace function public.refresh_show_with_episodes(
  p_show_id uuid,
  p_name text,
  p_overview text,
  p_poster_path text,
  p_backdrop_path text,
  p_status text,
  p_first_air_date date,
  p_genres text[],
  p_episodes jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.shows
  set name = p_name,
      overview = p_overview,
      poster_path = p_poster_path,
      backdrop_path = p_backdrop_path,
      status = p_status,
      first_air_date = p_first_air_date,
      genres = p_genres,
      last_refreshed_at = now()
  where id = p_show_id;

  if not found then
    raise exception 'show not found: %', p_show_id;
  end if;

  insert into public.episodes (
    show_id, tmdb_episode_id, season_number, episode_number,
    name, overview, air_date, still_path, runtime
  )
  select
    p_show_id,
    (e ->> 'tmdb_episode_id')::integer,
    (e ->> 'season_number')::integer,
    (e ->> 'episode_number')::integer,
    e ->> 'name',
    e ->> 'overview',
    (e ->> 'air_date')::date,
    e ->> 'still_path',
    (e ->> 'runtime')::integer
  from jsonb_array_elements(p_episodes) as e
  on conflict (show_id, season_number, episode_number)
  do update set
    tmdb_episode_id = excluded.tmdb_episode_id,
    name = excluded.name,
    overview = excluded.overview,
    air_date = excluded.air_date,
    still_path = excluded.still_path,
    runtime = excluded.runtime;

  return p_show_id;
end;
$$;

revoke execute on function public.refresh_show_with_episodes from public;
grant execute on function public.refresh_show_with_episodes to authenticated;
```

`where id = p_show_id` alone looks unscoped, but this function is `security invoker`: it runs with the caller's role, so the `shows_all_own` RLS policy (`using (user_id = auth.uid())`) still filters which row the `update` can see and touch. Refreshing another user's show updates zero rows, so `not found` fires and the function raises — the same defense-in-depth pattern as `add_show_with_episodes`.

- [ ] **Step 2: Apply the migration to the local stack**

```bash
pnpm db:reset
```

Expected: output ends with `Finished supabase db reset on branch <name>.` and no SQL errors.

- [ ] **Step 3: Regenerate typed Database types**

```bash
pnpm db:types
```

Expected: `src/lib/supabase/database.types.ts` is overwritten; `Database['public']['Functions']` now includes `refresh_show_with_episodes` with `Args`/`Returns` matching the SQL signature.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260703150000_add_refresh_show_function.sql src/lib/supabase/database.types.ts
git commit -m "feat: add refresh_show_with_episodes postgres function"
```

---

## Task 2: `getShowByTmdbId` — fetch a show and its episodes

**Files:**
- Create: `src/lib/library/get-show.ts`
- Test: `src/lib/library/get-show.test.ts`

**Interfaces:**
- Consumes: `Show`, `Episode`, `NewShowInput` (`src/lib/library/types.ts`); `addShow` (`src/lib/library/add-show.ts`); `createTestUserClient` (`src/lib/library/test-helpers.ts`).
- Produces: `interface ShowWithEpisodes { show: Show; episodes: Episode[] }`, `getShowByTmdbId(supabase: SupabaseClient<Database>, tmdbId: number): Promise<ShowWithEpisodes | null>`. Consumed by Task 8's `page.tsx`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/library/get-show.test.ts
import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { getShowByTmdbId } from './get-show'
import type { NewShowInput } from './types'

const sampleShow: NewShowInput = {
  tmdbId: 500,
  name: 'Detail Show',
  overview: 'A show with two seasons.',
  posterPath: '/poster.jpg',
  backdropPath: '/backdrop.jpg',
  status: 'Ended',
  firstAirDate: '2020-01-01',
  genres: ['Drama'],
  episodes: [
    {
      tmdbEpisodeId: 1,
      seasonNumber: 1,
      episodeNumber: 2,
      name: 'S1E2',
      overview: null,
      airDate: '2020-01-08',
      stillPath: null,
      runtime: 30,
    },
    {
      tmdbEpisodeId: 2,
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'S1E1',
      overview: null,
      airDate: '2020-01-01',
      stillPath: null,
      runtime: 30,
    },
    {
      tmdbEpisodeId: 3,
      seasonNumber: 2,
      episodeNumber: 1,
      name: 'S2E1',
      overview: null,
      airDate: '2021-01-01',
      stillPath: null,
      runtime: 30,
    },
  ],
}

describe('getShowByTmdbId', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns the show and its episodes ordered by season then episode number', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    await addShow(testUser.supabase, sampleShow)

    const result = await getShowByTmdbId(testUser.supabase, 500)

    expect(result).not.toBeNull()
    expect(result?.show.name).toBe('Detail Show')
    expect(
      result?.episodes.map((e) => [e.season_number, e.episode_number]),
    ).toEqual([
      [1, 1],
      [1, 2],
      [2, 1],
    ])
  })

  it('returns null when no show with that tmdb_id exists for this user', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const result = await getShowByTmdbId(testUser.supabase, 999999)

    expect(result).toBeNull()
  })

  it('returns null for a show that belongs to another user', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanup = async () => {
      await ownerA.cleanup()
      await ownerB.cleanup()
    }

    await addShow(ownerA.supabase, { ...sampleShow, tmdbId: 501 })

    const result = await getShowByTmdbId(ownerB.supabase, 501)

    expect(result).toBeNull()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/lib/library/get-show.test.ts`
Expected: FAIL — `./get-show` has no exported member `getShowByTmdbId`.

- [ ] **Step 3: Write `src/lib/library/get-show.ts`**

```ts
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Episode, Show } from './types'

export interface ShowWithEpisodes {
  show: Show
  episodes: Episode[]
}

export async function getShowByTmdbId(
  supabase: SupabaseClient<Database>,
  tmdbId: number,
): Promise<ShowWithEpisodes | null> {
  const { data: show, error: showError } = await supabase
    .from('shows')
    .select('*')
    .eq('tmdb_id', tmdbId)
    .maybeSingle()

  if (showError) {
    throw new Error(`Failed to load show: ${showError.message}`)
  }
  if (!show) return null

  const { data: episodes, error: episodesError } = await supabase
    .from('episodes')
    .select('*')
    .eq('show_id', show.id)
    .order('season_number', { ascending: true })
    .order('episode_number', { ascending: true })

  if (episodesError) {
    throw new Error(`Failed to load episodes: ${episodesError.message}`)
  }

  return { show, episodes: episodes ?? [] }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/lib/library/get-show.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/get-show.ts src/lib/library/get-show.test.ts
git commit -m "feat: add getShowByTmdbId library read"
```

---

## Task 3: `getWatchedEpisodeIds` — fetch which episodes of a show are watched

**Files:**
- Modify: `src/lib/library/watched-episodes.ts`
- Modify: `src/lib/library/watched-episodes.test.ts`

**Interfaces:**
- Consumes: `toggleEpisodeWatched`, `markSeasonWatched` (already in this file, for test setup); `addShow` (`src/lib/library/add-show.ts`); `createTestUserClient`.
- Produces: `getWatchedEpisodeIds(supabase: SupabaseClient<Database>, showId: string): Promise<Set<string>>`. Consumed by Task 8's `page.tsx`.

- [ ] **Step 1: Write the failing test**

Append to `src/lib/library/watched-episodes.test.ts` (add `getWatchedEpisodeIds` to the existing import from `./watched-episodes`):

```ts
import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import {
  toggleEpisodeWatched,
  markSeasonWatched,
  getWatchedEpisodeIds,
} from './watched-episodes'
import type { NewShowInput } from './types'
```

Then add this block at the end of the file, after the existing `describe('markSeasonWatched', ...)` block (it reuses `showWithTwoSeasons`, already defined above it in the file):

```ts
describe('getWatchedEpisodeIds', () => {
  let cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    await Promise.all(cleanups.map((cleanup) => cleanup()))
    cleanups = []
  })

  it('returns only the watched episode ids for the given show', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const showA = await addShow(testUser.supabase, {
      ...showWithTwoSeasons,
      tmdbId: 302,
    })
    const showB = await addShow(testUser.supabase, {
      ...showWithTwoSeasons,
      tmdbId: 303,
    })

    const { data: episodesA } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', showA.id)
    const { data: episodesB } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', showB.id)

    await toggleEpisodeWatched(testUser.supabase, episodesA![0].id, true)
    await toggleEpisodeWatched(testUser.supabase, episodesB![0].id, true)

    const watchedIds = await getWatchedEpisodeIds(testUser.supabase, showA.id)

    expect(watchedIds.has(episodesA![0].id)).toBe(true)
    expect(watchedIds.has(episodesB![0].id)).toBe(false)
    expect(watchedIds.size).toBe(1)
  })

  it('returns an empty set when nothing is watched', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, {
      ...showWithTwoSeasons,
      tmdbId: 304,
    })

    const watchedIds = await getWatchedEpisodeIds(testUser.supabase, show.id)

    expect(watchedIds.size).toBe(0)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/lib/library/watched-episodes.test.ts`
Expected: FAIL — `./watched-episodes` has no exported member `getWatchedEpisodeIds`.

- [ ] **Step 3: Add `getWatchedEpisodeIds` to `src/lib/library/watched-episodes.ts`**

Append to the end of the file:

```ts
export async function getWatchedEpisodeIds(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('watched_episodes')
    .select('episode_id, episodes!inner(show_id)')
    .eq('episodes.show_id', showId)

  if (error) {
    throw new Error(`Failed to load watched episodes: ${error.message}`)
  }

  return new Set((data ?? []).map((row) => row.episode_id))
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/lib/library/watched-episodes.test.ts`
Expected: PASS (existing tests + 2 new ones).

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/watched-episodes.ts src/lib/library/watched-episodes.test.ts
git commit -m "feat: add getWatchedEpisodeIds library read"
```

---

## Task 4: `refreshShow` — re-snapshot a show from fresh TMDB data

**Files:**
- Create: `src/lib/library/refresh-show.ts`
- Test: `src/lib/library/refresh-show.test.ts`

**Interfaces:**
- Consumes: `NewShowInput`, `Show` (`src/lib/library/types.ts`); `addShow`; `toggleEpisodeWatched`; `refresh_show_with_episodes` RPC (Task 1); `createTestUserClient`.
- Produces: `refreshShow(supabase: SupabaseClient<Database>, showId: string, input: NewShowInput): Promise<Show>`. Consumed by Task 5's `refreshShowFromTmdb` Server Action.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/library/refresh-show.test.ts
import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { toggleEpisodeWatched } from './watched-episodes'
import { refreshShow } from './refresh-show'
import type { NewShowInput } from './types'

const originalShow: NewShowInput = {
  tmdbId: 600,
  name: 'Refresh Show',
  overview: 'Original overview.',
  posterPath: '/poster.jpg',
  backdropPath: '/backdrop.jpg',
  status: 'Returning Series',
  firstAirDate: '2020-01-01',
  genres: ['Drama'],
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
  ],
}

describe('refreshShow', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('updates show metadata, bumps last_refreshed_at, and adds new episodes', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const added = await addShow(testUser.supabase, originalShow)

    const refreshed = await refreshShow(testUser.supabase, added.id, {
      ...originalShow,
      overview: 'Updated overview.',
      status: 'Ended',
      episodes: [
        ...originalShow.episodes,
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
    })

    expect(refreshed.overview).toBe('Updated overview.')
    expect(refreshed.status).toBe('Ended')
    expect(new Date(refreshed.last_refreshed_at).getTime()).toBeGreaterThanOrEqual(
      new Date(added.last_refreshed_at).getTime(),
    )

    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('*')
      .eq('show_id', added.id)
      .order('episode_number', { ascending: true })
    expect(episodes).toHaveLength(2)
  })

  it('preserves episode identity (and watched state) for unchanged episodes across a refresh', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const added = await addShow(testUser.supabase, originalShow)
    const { data: episodesBefore } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', added.id)
    const episodeId = episodesBefore![0].id

    await toggleEpisodeWatched(testUser.supabase, episodeId, true)

    await refreshShow(testUser.supabase, added.id, originalShow)

    const { data: episodesAfter } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', added.id)
    expect(episodesAfter![0].id).toBe(episodeId)

    const { data: watched } = await testUser.supabase
      .from('watched_episodes')
      .select('episode_id')
      .eq('episode_id', episodeId)
    expect(watched).toHaveLength(1)
  })

  it('rejects refreshing a show that belongs to another user', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanup = async () => {
      await ownerA.cleanup()
      await ownerB.cleanup()
    }

    const added = await addShow(ownerA.supabase, {
      ...originalShow,
      tmdbId: 601,
    })

    await expect(
      refreshShow(ownerB.supabase, added.id, originalShow),
    ).rejects.toThrow()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/lib/library/refresh-show.test.ts`
Expected: FAIL — `./refresh-show` has no exported member `refreshShow`.

- [ ] **Step 3: Write `src/lib/library/refresh-show.ts`**

```ts
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { NewShowInput, Show } from './types'

export async function refreshShow(
  supabase: SupabaseClient<Database>,
  showId: string,
  input: NewShowInput,
): Promise<Show> {
  const { error: rpcError } = await supabase.rpc('refresh_show_with_episodes', {
    p_show_id: showId,
    p_name: input.name,
    // generated Args type doesn't reflect that these Postgres params accept null
    p_overview: input.overview as string,
    p_poster_path: input.posterPath as string,
    p_backdrop_path: input.backdropPath as string,
    p_status: input.status as string,
    p_first_air_date: input.firstAirDate as string,
    p_genres: input.genres,
    p_episodes: input.episodes.map((episode) => ({
      tmdb_episode_id: episode.tmdbEpisodeId,
      season_number: episode.seasonNumber,
      episode_number: episode.episodeNumber,
      name: episode.name,
      overview: episode.overview,
      air_date: episode.airDate,
      still_path: episode.stillPath,
      runtime: episode.runtime,
    })),
  })

  if (rpcError) {
    throw new Error(`Failed to refresh show: ${rpcError.message}`)
  }

  const { data: show, error: fetchError } = await supabase
    .from('shows')
    .select('*')
    .eq('id', showId)
    .single()

  if (fetchError || !show) {
    throw new Error(`Failed to load refreshed show: ${fetchError?.message}`)
  }

  return show
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/lib/library/refresh-show.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Run the full test suite to check for regressions**

Run: `pnpm test`
Expected: PASS — all Phase 2/3/4 tests green.

- [ ] **Step 6: Commit**

```bash
git add src/lib/library/refresh-show.ts src/lib/library/refresh-show.test.ts
git commit -m "feat: add refreshShow library write"
```

---

## Task 5: Server Actions for the show detail page

**Files:**
- Create: `src/app/show/[tmdbId]/actions.ts`

**Interfaces:**
- Consumes: `setWatchStatus` (`src/lib/library/watch-status.ts`, Phase 2); `toggleEpisodeWatched`, `markSeasonWatched` (`src/lib/library/watched-episodes.ts`); `refreshShow` (Task 4); `getShowDetails`, `getSeasonDetails` (`src/lib/tmdb/client.ts`, Phase 3); `buildNewShowInput` (`src/lib/tmdb/to-new-show-input.ts`, Phase 3); `WatchStatus` (`src/lib/library/types.ts`); `createClient` (`@/lib/supabase/server`).
- Produces: `updateWatchStatus(showId: string, tmdbId: number, status: WatchStatus): Promise<void>`, `toggleWatched(tmdbId: number, episodeId: string, watched: boolean): Promise<void>`, `toggleSeasonWatched(tmdbId: number, showId: string, seasonNumber: number, watched: boolean): Promise<void>`, `refreshShowFromTmdb(showId: string, tmdbId: number): Promise<void>`. Consumed by Task 6's `status-select.tsx`/`refresh-button.tsx` and Task 7's `seasons-accordion.tsx`.

- [ ] **Step 1: Write `src/app/show/[tmdbId]/actions.ts`**

```ts
'use server'

import { revalidatePath } from 'next/cache'
import { refreshShow } from '@/lib/library/refresh-show'
import type { WatchStatus } from '@/lib/library/types'
import { setWatchStatus } from '@/lib/library/watch-status'
import {
  markSeasonWatched,
  toggleEpisodeWatched,
} from '@/lib/library/watched-episodes'
import { createClient } from '@/lib/supabase/server'
import { getSeasonDetails, getShowDetails } from '@/lib/tmdb/client'
import { buildNewShowInput } from '@/lib/tmdb/to-new-show-input'

export async function updateWatchStatus(
  showId: string,
  tmdbId: number,
  status: WatchStatus,
): Promise<void> {
  const supabase = await createClient()
  await setWatchStatus(supabase, showId, status)
  revalidatePath(`/show/${tmdbId}`)
}

export async function toggleWatched(
  tmdbId: number,
  episodeId: string,
  watched: boolean,
): Promise<void> {
  const supabase = await createClient()
  await toggleEpisodeWatched(supabase, episodeId, watched)
  revalidatePath(`/show/${tmdbId}`)
}

export async function toggleSeasonWatched(
  tmdbId: number,
  showId: string,
  seasonNumber: number,
  watched: boolean,
): Promise<void> {
  const supabase = await createClient()
  await markSeasonWatched(supabase, showId, seasonNumber, watched)
  revalidatePath(`/show/${tmdbId}`)
}

export async function refreshShowFromTmdb(
  showId: string,
  tmdbId: number,
): Promise<void> {
  const show = await getShowDetails(tmdbId)
  const seasons = await Promise.all(
    show.seasons.map((season) => getSeasonDetails(tmdbId, season.seasonNumber)),
  )
  const input = buildNewShowInput(show, seasons)

  const supabase = await createClient()
  await refreshShow(supabase, showId, input)

  revalidatePath(`/show/${tmdbId}`)
}
```

Every action takes `tmdbId` (not just `showId`) purely to build the `revalidatePath` target — the route is keyed by `tmdbId`, not the internal `show.id`.

- [ ] **Step 2: Manually verify (automated tests are out of scope per this phase's Global Constraints)**

Exercised end-to-end in Task 8's manual verification step, once the page and its Client Components can call these actions from the browser.

- [ ] **Step 3: Commit**

```bash
git add src/app/show/[tmdbId]/actions.ts
git commit -m "feat: add show detail server actions"
```

---

## Task 6: Watch-status selector and refresh button

**Files:**
- Create: `src/app/show/[tmdbId]/status-select.tsx`
- Create: `src/app/show/[tmdbId]/refresh-button.tsx`

**Interfaces:**
- Consumes: `updateWatchStatus`, `refreshShowFromTmdb` (Task 5); `WatchStatus` (`src/lib/library/types.ts`).
- Produces: `StatusSelect({ showId, tmdbId, initialStatus }: { showId: string; tmdbId: number; initialStatus: WatchStatus })`, `RefreshButton({ showId, tmdbId }: { showId: string; tmdbId: number })`. Both consumed by Task 8's `page.tsx`.

- [ ] **Step 1: Write `src/app/show/[tmdbId]/status-select.tsx`**

```tsx
'use client'

import { useState, useTransition } from 'react'
import { updateWatchStatus } from './actions'
import type { WatchStatus } from '@/lib/library/types'

const STATUS_OPTIONS: { value: WatchStatus; label: string }[] = [
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan to Watch' },
  { value: 'completed', label: 'Completed' },
  { value: 'dropped', label: 'Dropped' },
]

export function StatusSelect({
  showId,
  tmdbId,
  initialStatus,
}: {
  showId: string
  tmdbId: number
  initialStatus: WatchStatus
}) {
  const [status, setStatus] = useState<WatchStatus>(initialStatus)
  const [isPending, startTransition] = useTransition()

  function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value as WatchStatus
    setStatus(next)
    startTransition(async () => {
      await updateWatchStatus(showId, tmdbId, next)
    })
  }

  return (
    <select
      value={status}
      onChange={handleChange}
      disabled={isPending}
      className="rounded-md border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-neutral-100 disabled:opacity-50"
    >
      {STATUS_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}
```

- [ ] **Step 2: Write `src/app/show/[tmdbId]/refresh-button.tsx`**

```tsx
'use client'

import { useTransition } from 'react'
import { refreshShowFromTmdb } from './actions'

export function RefreshButton({
  showId,
  tmdbId,
}: {
  showId: string
  tmdbId: number
}) {
  const [isPending, startTransition] = useTransition()

  function handleClick() {
    startTransition(async () => {
      await refreshShowFromTmdb(showId, tmdbId)
    })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      className="rounded-md border border-neutral-700 px-3 py-1.5 text-sm text-neutral-100 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {isPending ? 'Refreshing…' : 'Refresh from TMDB'}
    </button>
  )
}
```

- [ ] **Step 3: Manually verify (automated tests are out of scope per this phase's Global Constraints)**

Exercised end-to-end in Task 8's manual verification step.

- [ ] **Step 4: Commit**

```bash
git add src/app/show/[tmdbId]/status-select.tsx src/app/show/[tmdbId]/refresh-button.tsx
git commit -m "feat: add watch-status selector and refresh button"
```

---

## Task 7: Seasons accordion with episode/season watched toggles

**Files:**
- Create: `src/app/show/[tmdbId]/seasons-accordion.tsx`

**Interfaces:**
- Consumes: `toggleWatched`, `toggleSeasonWatched` (Task 5); `Episode` (`src/lib/library/types.ts`).
- Produces: `SeasonsAccordion({ showId, tmdbId, episodes, initialWatchedIds }: { showId: string; tmdbId: number; episodes: Episode[]; initialWatchedIds: string[] })`. Consumed by Task 8's `page.tsx`.

- [ ] **Step 1: Write `src/app/show/[tmdbId]/seasons-accordion.tsx`**

```tsx
'use client'

import { useState, useTransition } from 'react'
import { toggleSeasonWatched, toggleWatched } from './actions'
import type { Episode } from '@/lib/library/types'

interface SeasonGroup {
  seasonNumber: number
  episodes: Episode[]
}

function groupBySeason(episodes: Episode[]): SeasonGroup[] {
  const bySeasonNumber = new Map<number, Episode[]>()
  for (const episode of episodes) {
    const group = bySeasonNumber.get(episode.season_number) ?? []
    group.push(episode)
    bySeasonNumber.set(episode.season_number, group)
  }
  return Array.from(bySeasonNumber.entries())
    .sort(([a], [b]) => a - b)
    .map(([seasonNumber, seasonEpisodes]) => ({
      seasonNumber,
      episodes: seasonEpisodes,
    }))
}

function seasonLabel(seasonNumber: number): string {
  return seasonNumber === 0 ? 'Specials' : `Season ${seasonNumber}`
}

export function SeasonsAccordion({
  showId,
  tmdbId,
  episodes,
  initialWatchedIds,
}: {
  showId: string
  tmdbId: number
  episodes: Episode[]
  initialWatchedIds: string[]
}) {
  const [watchedIds, setWatchedIds] = useState<Set<string>>(
    () => new Set(initialWatchedIds),
  )
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [, startTransition] = useTransition()

  const seasons = groupBySeason(episodes)

  function toggleExpanded(seasonNumber: number) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(seasonNumber)) {
        next.delete(seasonNumber)
      } else {
        next.add(seasonNumber)
      }
      return next
    })
  }

  function handleEpisodeToggle(episodeId: string, watched: boolean) {
    setWatchedIds((prev) => {
      const next = new Set(prev)
      if (watched) {
        next.add(episodeId)
      } else {
        next.delete(episodeId)
      }
      return next
    })
    startTransition(async () => {
      await toggleWatched(tmdbId, episodeId, watched)
    })
  }

  function handleSeasonToggle(
    seasonNumber: number,
    seasonEpisodes: Episode[],
    watched: boolean,
  ) {
    setWatchedIds((prev) => {
      const next = new Set(prev)
      for (const episode of seasonEpisodes) {
        if (watched) {
          next.add(episode.id)
        } else {
          next.delete(episode.id)
        }
      }
      return next
    })
    startTransition(async () => {
      await toggleSeasonWatched(tmdbId, showId, seasonNumber, watched)
    })
  }

  return (
    <div className="mt-8 flex flex-col gap-2">
      {seasons.map(({ seasonNumber, episodes: seasonEpisodes }) => {
        const allWatched = seasonEpisodes.every((episode) =>
          watchedIds.has(episode.id),
        )
        const isExpanded = expanded.has(seasonNumber)
        const watchedCount = seasonEpisodes.filter((episode) =>
          watchedIds.has(episode.id),
        ).length

        return (
          <div
            key={seasonNumber}
            className="rounded-lg border border-neutral-800 bg-neutral-900"
          >
            <div className="flex items-center justify-between gap-4 p-4">
              <button
                type="button"
                onClick={() => toggleExpanded(seasonNumber)}
                className="flex-1 text-left text-sm font-medium text-neutral-100"
              >
                {isExpanded ? '▾' : '▸'} {seasonLabel(seasonNumber)}{' '}
                <span className="text-neutral-400">
                  ({watchedCount}/{seasonEpisodes.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleSeasonToggle(seasonNumber, seasonEpisodes, !allWatched)
                }
                className="shrink-0 rounded-md border border-neutral-700 px-3 py-1 text-xs text-neutral-100 hover:bg-neutral-800"
              >
                {allWatched ? 'Mark season unwatched' : 'Mark season watched'}
              </button>
            </div>

            {isExpanded ? (
              <ul className="flex flex-col gap-3 border-t border-neutral-800 p-4">
                {seasonEpisodes.map((episode) => (
                  <li key={episode.id} className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={watchedIds.has(episode.id)}
                      onChange={(event) =>
                        handleEpisodeToggle(episode.id, event.target.checked)
                      }
                      className="mt-1"
                    />
                    <div>
                      <p className="text-sm text-neutral-100">
                        E{episode.episode_number} · {episode.name ?? 'Untitled'}
                      </p>
                      <p className="text-xs text-neutral-400">
                        {episode.air_date ?? 'Unknown air date'}
                      </p>
                      {episode.overview ? (
                        <p className="mt-1 text-xs text-neutral-500">
                          {episode.overview}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
```

- [ ] **Step 2: Manually verify (automated tests are out of scope per this phase's Global Constraints)**

Exercised end-to-end in Task 8's manual verification step.

- [ ] **Step 3: Commit**

```bash
git add src/app/show/[tmdbId]/seasons-accordion.tsx
git commit -m "feat: add seasons accordion with episode/season watched toggles"
```

---

## Task 8: Show detail page, search page link, verification

**Files:**
- Create: `src/app/show/[tmdbId]/page.tsx`
- Modify: `src/app/search/search-form.tsx`

**Interfaces:**
- Consumes: `getShowByTmdbId` (Task 2); `getWatchedEpisodeIds` (Task 3); `getProgress` (`src/lib/library/progress.ts`, Phase 2); `tmdbImageUrl` (`src/lib/tmdb/image.ts`, Phase 3); `StatusSelect`, `RefreshButton` (Task 6); `SeasonsAccordion` (Task 7); `createClient` (`@/lib/supabase/server`).
- Produces: the `/show/[tmdbId]` page. Nothing downstream in this phase consumes it — it's the milestone deliverable.

- [ ] **Step 1: Write `src/app/show/[tmdbId]/page.tsx`**

```tsx
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { getShowByTmdbId } from '@/lib/library/get-show'
import { getProgress } from '@/lib/library/progress'
import { getWatchedEpisodeIds } from '@/lib/library/watched-episodes'
import { createClient } from '@/lib/supabase/server'
import { tmdbImageUrl } from '@/lib/tmdb/image'
import { RefreshButton } from './refresh-button'
import { SeasonsAccordion } from './seasons-accordion'
import { StatusSelect } from './status-select'

export default async function ShowDetailPage({
  params,
}: {
  params: Promise<{ tmdbId: string }>
}) {
  const { tmdbId } = await params
  const tmdbIdNumber = Number(tmdbId)

  const supabase = await createClient()
  const result = await getShowByTmdbId(supabase, tmdbIdNumber)
  if (!result) notFound()

  const { show, episodes } = result

  const [watchedIds, progress] = await Promise.all([
    getWatchedEpisodeIds(supabase, show.id),
    getProgress(supabase, show.id),
  ])

  const backdropUrl = tmdbImageUrl(show.backdrop_path, 'original')
  const posterUrl = tmdbImageUrl(show.poster_path)
  const progressPercent =
    progress.total > 0 ? Math.round((progress.watched / progress.total) * 100) : 0

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100">
      <div className="relative h-64 w-full bg-neutral-900 sm:h-80">
        {backdropUrl ? (
          <Image
            src={backdropUrl}
            alt=""
            fill
            sizes="100vw"
            className="object-cover opacity-40"
            priority
          />
        ) : null}
      </div>

      <div className="mx-auto -mt-24 flex max-w-4xl flex-col gap-6 px-6 pb-16 sm:flex-row">
        <div className="relative aspect-[2/3] w-40 shrink-0 overflow-hidden rounded-lg border border-neutral-800 bg-neutral-800 sm:w-56">
          {posterUrl ? (
            <Image
              src={posterUrl}
              alt={show.name}
              fill
              sizes="224px"
              className="object-cover"
            />
          ) : null}
        </div>

        <div className="flex flex-1 flex-col gap-4 pt-4">
          <div>
            <h1 className="text-2xl font-semibold">{show.name}</h1>
            <p className="mt-1 text-sm text-neutral-400">
              {show.status ?? 'Unknown status'}
              {show.first_air_date ? ` · ${show.first_air_date.slice(0, 4)}` : ''}
              {show.genres.length > 0 ? ` · ${show.genres.join(', ')}` : ''}
            </p>
          </div>

          {show.overview ? (
            <p className="text-sm text-neutral-300">{show.overview}</p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <StatusSelect
              showId={show.id}
              tmdbId={tmdbIdNumber}
              initialStatus={show.watch_status}
            />
            <RefreshButton showId={show.id} tmdbId={tmdbIdNumber} />
          </div>

          <div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-800">
              <div
                className="h-full bg-neutral-100"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              {progress.watched}/{progress.total} episodes
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-6">
        <SeasonsAccordion
          showId={show.id}
          tmdbId={tmdbIdNumber}
          episodes={episodes}
          initialWatchedIds={Array.from(watchedIds)}
        />
      </div>
    </main>
  )
}
```

- [ ] **Step 2: Link already-added search results to the show detail page**

Modify `src/app/search/search-form.tsx`. Add the import:

```tsx
import Link from 'next/link'
```

Replace the button block (the single `<button>` that currently reads `disabled={alreadyAdded || ...}`) with a conditional: a `Link` when already added, the existing `Add` button otherwise.

```tsx
                {alreadyAdded ? (
                  <Link
                    href={`/show/${result.tmdbId}`}
                    className="mt-auto rounded-md border border-neutral-700 px-3 py-1.5 text-center text-sm text-neutral-100 hover:bg-neutral-800"
                  >
                    View in library
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={isPending && addingId === result.tmdbId}
                    onClick={() => handleAdd(result.tmdbId)}
                    className="mt-auto rounded-md border border-neutral-700 px-3 py-1.5 text-sm text-neutral-100 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isPending && addingId === result.tmdbId ? 'Adding…' : 'Add'}
                  </button>
                )}
```

- [ ] **Step 3: Run the full test suite**

Run: `pnpm test`
Expected: PASS — no regressions from Tasks 1–4's new tests.

- [ ] **Step 4: Run typecheck and lint**

```bash
pnpm exec tsc --noEmit
pnpm lint
```

Expected: both clean.

- [ ] **Step 5: Manual end-to-end verification in the browser**

Prerequisites: local Supabase stack running (`pnpm db:start`), `TMDB_API_KEY` set in `.env.local`, Supabase project vars set in `.env.local`.

```bash
pnpm dev
```

Then, signed in as the app's one user:
1. Go to `/search`, add a show (e.g. "Breaking Bad") if not already in the library.
2. Click "View in library" on the added result → lands on `/show/[tmdbId]`.
3. Confirm the backdrop, poster, title, status badge, genres, and synopsis render.
4. Confirm the progress bar reads `0/N episodes`.
5. Change the watch-status dropdown to "Watching" — confirm it holds the new value (no flicker back to the old one).
6. Expand a season, check an episode's checkbox — confirm the season's `(x/y)` count updates immediately and the top progress bar updates after the action resolves (reload if it doesn't auto-refresh).
7. Click "Mark season watched" on a season with unwatched episodes — confirm every episode checkbox in that season becomes checked, then click again — confirm they all uncheck.
8. Click "Refresh from TMDB" — confirm the button shows "Refreshing…" then returns to normal, and that the episode you checked in step 6 is still checked afterward (watch state survives refresh).
9. Reload the page — confirm watch-status, checked episodes, and progress all persisted (they're read from Supabase, not just client state).
10. Visit `/show/999999999` (a `tmdb_id` not in the library) — confirm a 404 page renders.

- [ ] **Step 6: Commit**

```bash
git add src/app/show/[tmdbId]/page.tsx src/app/search/search-form.tsx
git commit -m "feat: add show detail page with tracking controls"
```

---

## Self-Review Notes

- **Spec coverage:** Backdrop hero with poster, title, status badge, genres, synopsis ✅ Task 8. Progress bar ✅ Task 8 (`getProgress` from Phase 2). `watch_status` selector ✅ Task 6/8. Seasons accordion, episode watched toggle, "mark entire season watched" ✅ Task 7/8. "Refresh from TMDB" button, re-snapshots metadata + episodes, `watched_episodes` untouched ✅ Task 1 (Postgres upsert-by-identity), Task 4 (`refreshShow`), Task 6/8 (`RefreshButton`). Season 0 stored and shown but excluded from progress math ✅ unchanged from Phase 2's `show_progress` view; accordion renders it as "Specials" (Task 7).
- **Placeholder scan:** none — every step has runnable code.
- **Type consistency:** `ShowWithEpisodes` (Task 2) fields (`show`, `episodes`) match what `page.tsx` destructures (Task 8). `getWatchedEpisodeIds` return type `Set<string>` (Task 3) is converted to `Array<string>` once, at the `page.tsx`/`SeasonsAccordion` boundary (Task 8), matching `SeasonsAccordion`'s `initialWatchedIds: string[]` prop (Task 7). `refreshShow(supabase, showId, input: NewShowInput)` (Task 4) signature matches the call in `refreshShowFromTmdb` (Task 5), which builds `input` via `buildNewShowInput` — the same function and type Phase 3's `addShowToLibrary` already uses, so no new mapping logic was introduced. Every Server Action in Task 5 takes `tmdbId` as an explicit parameter (not derived from `showId`), and every Task 6/7 Client Component call site passes it — consistent throughout.
