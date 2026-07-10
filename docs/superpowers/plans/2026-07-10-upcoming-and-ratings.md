# Upcoming Episodes + TMDB Ratings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an "Upcoming" episodes section to the Home page, and display TMDB's aggregate rating (★ score) on shows and episodes — both without increasing TMDB API call volume (free-tier constraint).

**Architecture:** Upcoming episodes is a pure read against the existing `episodes` table (already snapshots future air dates on add/refresh) — a new `getUpcomingAired` mirrors `getRecentlyAired` exactly, just flipped in direction. Ratings piggyback on the two TMDB endpoints already called on add/refresh (`/tv/{id}`, `/tv/{id}/season/{n}`) — both already return `vote_average`/`vote_count` in their payload; we only need to map and persist fields that were previously discarded. New `shows.vote_average`/`vote_count` and `episodes.vote_average`/`vote_count` columns, threaded through the existing add/refresh RPC functions.

**Tech Stack:** Next.js (App Router) server components, Supabase (Postgres, RPC functions), TypeScript, Tailwind, Vitest.

## Global Constraints

- Zero new TMDB API calls. Ratings reuse fields already present in responses from endpoints the app already calls on add/refresh. Upcoming episodes is a pure DB read.
- No backfill script for shows already in the library — their `vote_average`/`vote_count` stay `null` until the show is next refreshed (user confirmed this explicitly).
- `vote_count === 0` (TMDB's actual value for a not-yet-voted-on episode/show — TMDB returns `0`, not `null`, in that case) must be treated as "no rating to display," not "★ 0.0". Gate all rating display on `vote_count != null && vote_count > 0`, not on `vote_average` alone.
- Upcoming episodes window is 14 days, ascending by air date, excludes shows with `watch_status = 'dropped'`.
- `NewShowInput`/`NewEpisodeInput`'s new `voteAverage`/`voteCount` fields are **optional** (`?: number | null`), not required — there are 14 existing test files that construct `NewShowInput` literals without them; making the fields required would force touching all of them for no reason. `addShow`/`refreshShow` default to `null` when omitted.
- No sort/filter by rating anywhere. No user-entered ratings. No push notifications for upcoming episodes.
- Follow existing UI conventions: plain-glyph indicators (the app already uses `▸` for the accordion chevron — use `★` the same way, not an icon library), `text-gold` / `#e7b768` for the accent color, no new component/UI test layer (the project's only tests are server-side data-layer tests via a real local Supabase instance — this stays true for every task below).

---

## File Structure

- Create `src/lib/library/upcoming-aired.ts` + `.test.ts` — mirrors `recently-aired.ts`.
- Modify `src/app/page.tsx` — new "Upcoming" section.
- Create `supabase/migrations/20260710000000_add_vote_average_to_shows_and_episodes.sql` — new columns + updated RPC functions.
- Regenerate `src/lib/supabase/database.types.ts`.
- Modify `src/lib/library/catch-up.test.ts` — its `episode()` fixture builds a full `Episode` (DB Row type) literal, which will gain two new required (nullable) keys.
- Modify `src/lib/tmdb/types.ts`, `src/lib/tmdb/client.ts`, `src/lib/tmdb/client.test.ts` — map `vote_average`/`vote_count` from TMDB responses.
- Modify `src/lib/library/types.ts`, `src/lib/tmdb/to-new-show-input.ts`, `src/lib/tmdb/to-new-show-input.test.ts` — thread the fields through to `NewShowInput`/`NewEpisodeInput`.
- Modify `src/lib/library/add-show.ts`, `src/lib/library/add-show.test.ts` — pass fields into the `add_show_with_episodes` RPC call.
- Modify `src/lib/library/refresh-show.ts`, `src/lib/library/refresh-show.test.ts` — same for `refresh_show_with_episodes`.
- Modify `src/app/show/[tmdbId]/page.tsx` — show-level rating badge.
- Modify `src/app/library/page.tsx` — library card rating badge.
- Modify `src/app/show/[tmdbId]/seasons-accordion.tsx` — per-episode rating.

---

### Task 1: Upcoming episodes data layer

**Files:**
- Create: `src/lib/library/upcoming-aired.ts`
- Test: `src/lib/library/upcoming-aired.test.ts`

**Interfaces:**
- Consumes: `Show`, `Episode`, `NewShowInput` from `./types`; `addShow` from `./add-show`; `setWatchStatus` from `./watch-status`; `createTestUserClient` from `./test-helpers` (test only).
- Produces: `UpcomingAiredItem { show: Show; episode: Episode }`, `getUpcomingAired(supabase, windowDays = 14): Promise<UpcomingAiredItem[]>` — used by Task 2 (`src/app/page.tsx`).

- [ ] **Step 1: Write the failing tests**

```ts
// src/lib/library/upcoming-aired.test.ts
import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { setWatchStatus } from './watch-status'
import { getUpcomingAired } from './upcoming-aired'
import type { NewShowInput } from './types'

function isoDaysFromNow(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function baseShow(overrides: Partial<NewShowInput>): NewShowInput {
  return {
    tmdbId: 1000,
    name: 'Upcoming Show',
    overview: null,
    posterPath: null,
    backdropPath: null,
    status: 'Returning Series',
    firstAirDate: '2020-01-01',
    genres: [],
    episodes: [],
    ...overrides,
  }
}

describe('getUpcomingAired', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns episodes airing within the window, soonest first', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = baseShow({
      tmdbId: 1000,
      episodes: [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Today',
          overview: null,
          airDate: isoDaysFromNow(0),
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 2,
          seasonNumber: 1,
          episodeNumber: 2,
          name: 'In Ten Days',
          overview: null,
          airDate: isoDaysFromNow(10),
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 3,
          seasonNumber: 1,
          episodeNumber: 3,
          name: 'In Three Days',
          overview: null,
          airDate: isoDaysFromNow(3),
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 4,
          seasonNumber: 1,
          episodeNumber: 4,
          name: 'In Twenty Days',
          overview: null,
          airDate: isoDaysFromNow(20),
          stillPath: null,
          runtime: 30,
        },
      ],
    })
    await addShow(testUser.supabase, show)

    const result = await getUpcomingAired(testUser.supabase, 14)

    expect(result.map((item) => item.episode.name)).toEqual([
      'In Three Days',
      'In Ten Days',
    ])
    expect(result[0].show.name).toBe('Upcoming Show')
  })

  it('excludes episodes belonging to a dropped show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = baseShow({
      tmdbId: 1001,
      name: 'Dropped Show',
      episodes: [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Soon',
          overview: null,
          airDate: isoDaysFromNow(3),
          stillPath: null,
          runtime: 30,
        },
      ],
    })
    const added = await addShow(testUser.supabase, show)
    await setWatchStatus(testUser.supabase, added.id, 'dropped')

    const result = await getUpcomingAired(testUser.supabase, 14)

    expect(result).toHaveLength(0)
  })

  it('returns an empty list when nothing airs in the window', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = baseShow({
      tmdbId: 1002,
      episodes: [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Far Future',
          overview: null,
          airDate: isoDaysFromNow(400),
          stillPath: null,
          runtime: 30,
        },
      ],
    })
    await addShow(testUser.supabase, show)

    const result = await getUpcomingAired(testUser.supabase, 14)

    expect(result).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test -- upcoming-aired`
Expected: FAIL — `Cannot find module './upcoming-aired'` (file doesn't exist yet).

- [ ] **Step 3: Implement `getUpcomingAired`**

```ts
// src/lib/library/upcoming-aired.ts
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Episode, Show } from './types'

export interface UpcomingAiredItem {
  show: Show
  episode: Episode
}

const DEFAULT_WINDOW_DAYS = 14

function isoDateDaysFromNow(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

export async function getUpcomingAired(
  supabase: SupabaseClient<Database>,
  windowDays: number = DEFAULT_WINDOW_DAYS,
): Promise<UpcomingAiredItem[]> {
  const tomorrow = isoDateDaysFromNow(1)
  const until = isoDateDaysFromNow(windowDays)

  const [
    { data: episodes, error },
    { data: shows, error: showsError },
  ] = await Promise.all([
    supabase
      .from('episodes')
      .select('*')
      .gte('air_date', tomorrow)
      .lte('air_date', until)
      .order('air_date', { ascending: true }),
    supabase.from('shows').select('*').neq('watch_status', 'dropped'),
  ])

  if (error) {
    throw new Error(`Failed to load upcoming episodes: ${error.message}`)
  }
  if (!episodes || episodes.length === 0) return []

  if (showsError) {
    throw new Error(
      `Failed to load shows for upcoming episodes: ${showsError.message}`,
    )
  }

  const showById = new Map((shows ?? []).map((show) => [show.id, show]))

  return episodes.flatMap((episode) => {
    const show = showById.get(episode.show_id)
    return show ? [{ show, episode }] : []
  })
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test -- upcoming-aired`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/upcoming-aired.ts src/lib/library/upcoming-aired.test.ts
git commit -m "$(cat <<'EOF'
feat: add getUpcomingAired data layer

Mirrors getRecentlyAired but looks forward instead of back, and
excludes dropped shows. Pure DB read against episodes.air_date, which
already holds future dates for every season already snapshotted — no
new TMDB call involved.
EOF
)"
```

---

### Task 2: "Upcoming" section on Home

**Files:**
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `getUpcomingAired(supabase, windowDays?)` and `UpcomingAiredItem` from Task 1 (`src/lib/library/upcoming-aired.ts`).

- [ ] **Step 1: Add the import**

In `src/app/page.tsx`, add alongside the other `@/lib/library/*` imports:

```ts
import { getUpcomingAired } from '@/lib/library/upcoming-aired'
```

- [ ] **Step 2: Fetch upcoming episodes alongside the existing data**

Replace:

```tsx
  const [
    {
      data: { user },
    },
    continueWatching,
    recentlyAired,
  ] = await Promise.all([
    supabase.auth.getUser(),
    getContinueWatching(supabase),
    getRecentlyAired(supabase),
  ])
```

with:

```tsx
  const [
    {
      data: { user },
    },
    continueWatching,
    upcomingAired,
    recentlyAired,
  ] = await Promise.all([
    supabase.auth.getUser(),
    getContinueWatching(supabase),
    getUpcomingAired(supabase),
    getRecentlyAired(supabase),
  ])
```

- [ ] **Step 3: Insert the "Upcoming" section**

Insert this new `<section>` between the "Continue watching" section's closing `</section>` and the "Recently aired" section's opening `<section>`:

```tsx
      <section className="flex flex-col gap-3">
        <h2 className="text-xs tracking-[0.14em] text-muted uppercase">
          Upcoming
        </h2>
        {upcomingAired.length === 0 ? (
          <p className="text-sm text-body">Nothing airing in the next two weeks.</p>
        ) : (
          <ul className="flex flex-col">
            {upcomingAired.map(({ show, episode }) => {
              const thumbUrl = tmdbImageUrl(show.poster_path, 'w200')
              return (
                <li key={episode.id} className="border-b border-border-soft last:border-b-0">
                  <Link href={`/show/${show.tmdb_id}`} className="flex items-center gap-3.5 py-2.5">
                    <div
                      className="poster-fallback h-11 w-11 shrink-0 overflow-hidden rounded-[10px] bg-cover bg-center"
                      style={thumbUrl ? { backgroundImage: `url(${thumbUrl})` } : undefined}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-primary">
                        {show.name}{' '}
                        <span className="font-normal text-faint">
                          · S{episode.season_number} E{episode.episode_number}
                        </span>
                      </p>
                      <p className="truncate text-xs text-muted">{episode.name ?? 'Untitled'}</p>
                    </div>
                    <span className="shrink-0 text-xs text-muted">{episode.air_date}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
```

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Manual verification**

Run: `pnpm dev`, open `http://localhost:3000`. Confirm:
- An "Upcoming" section renders between "Continue watching" and "Recently aired".
- If no shows have upcoming episodes, it shows "Nothing airing in the next two weeks."
- If a show in your library has an unaired episode within 14 days, it appears there, and clicking it navigates to that show.

Stop the dev server after checking (Ctrl+C).

- [ ] **Step 6: Run full test suite (regression check)**

Run: `pnpm test`
Expected: PASS, no regressions.

- [ ] **Step 7: Commit**

```bash
git add src/app/page.tsx
git commit -m "$(cat <<'EOF'
feat: show upcoming episodes on the home page

New section between Continue Watching and Recently Aired, mirroring
the latter's layout, listing episodes airing in the next 14 days.
EOF
)"
```

---

### Task 3: Database migration — rating columns + RPC functions

**Files:**
- Create: `supabase/migrations/20260710000000_add_vote_average_to_shows_and_episodes.sql`
- Modify: `src/lib/supabase/database.types.ts` (regenerated, not hand-edited)
- Modify: `src/lib/library/catch-up.test.ts`

**Interfaces:**
- Produces: `shows.vote_average numeric | null`, `shows.vote_count integer | null`, `episodes.vote_average numeric | null`, `episodes.vote_count integer | null` (flow automatically into the generated `Show`/`Episode` types after `pnpm db:types`). `add_show_with_episodes` and `refresh_show_with_episodes` RPCs gain `p_vote_average numeric`, `p_vote_count integer` params, and their `p_episodes` jsonb array items gain `vote_average`/`vote_count` keys — consumed by Task 6 (`add-show.ts`, `refresh-show.ts`).

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/20260710000000_add_vote_average_to_shows_and_episodes.sql

alter table public.shows
  add column vote_average numeric,
  add column vote_count integer;

alter table public.episodes
  add column vote_average numeric,
  add column vote_count integer;

-- add_show_with_episodes gains two new params (p_vote_average, p_vote_count)
-- and stores vote_average/vote_count on both the show and each episode.
-- The old signature must be dropped first: `create or replace function`
-- does not replace a function whose parameter list differs, it creates a
-- separate overload, which would leave the old signature callable (and
-- ambiguous) alongside the new one.
drop function if exists public.add_show_with_episodes(
  integer, text, text, text, text, text, date, text[], jsonb
);

create function public.add_show_with_episodes(
  p_tmdb_id integer,
  p_name text,
  p_overview text,
  p_poster_path text,
  p_backdrop_path text,
  p_status text,
  p_first_air_date date,
  p_genres text[],
  p_vote_average numeric,
  p_vote_count integer,
  p_episodes jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_show_id uuid;
begin
  insert into public.shows (
    tmdb_id, name, overview, poster_path, backdrop_path,
    status, first_air_date, genres, vote_average, vote_count
  )
  values (
    p_tmdb_id, p_name, p_overview, p_poster_path, p_backdrop_path,
    p_status, p_first_air_date, p_genres, p_vote_average, p_vote_count
  )
  returning id into v_show_id;

  insert into public.episodes (
    show_id, tmdb_episode_id, season_number, episode_number,
    name, overview, air_date, still_path, runtime, vote_average, vote_count
  )
  select
    v_show_id,
    (e ->> 'tmdb_episode_id')::integer,
    (e ->> 'season_number')::integer,
    (e ->> 'episode_number')::integer,
    e ->> 'name',
    e ->> 'overview',
    (e ->> 'air_date')::date,
    e ->> 'still_path',
    (e ->> 'runtime')::integer,
    (e ->> 'vote_average')::numeric,
    (e ->> 'vote_count')::integer
  from jsonb_array_elements(p_episodes) as e;

  return v_show_id;
end;
$$;

revoke execute on function public.add_show_with_episodes from public;
grant execute on function public.add_show_with_episodes to authenticated;

-- refresh_show_with_episodes: same treatment.
drop function if exists public.refresh_show_with_episodes(
  uuid, text, text, text, text, text, date, text[], jsonb
);

create function public.refresh_show_with_episodes(
  p_show_id uuid,
  p_name text,
  p_overview text,
  p_poster_path text,
  p_backdrop_path text,
  p_status text,
  p_first_air_date date,
  p_genres text[],
  p_vote_average numeric,
  p_vote_count integer,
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
      vote_average = p_vote_average,
      vote_count = p_vote_count,
      last_refreshed_at = now()
  where id = p_show_id;

  if not found then
    raise exception 'show not found: %', p_show_id;
  end if;

  insert into public.episodes (
    show_id, tmdb_episode_id, season_number, episode_number,
    name, overview, air_date, still_path, runtime, vote_average, vote_count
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
    (e ->> 'runtime')::integer,
    (e ->> 'vote_average')::numeric,
    (e ->> 'vote_count')::integer
  from jsonb_array_elements(p_episodes) as e
  on conflict (show_id, season_number, episode_number)
  do update set
    tmdb_episode_id = excluded.tmdb_episode_id,
    name = excluded.name,
    overview = excluded.overview,
    air_date = excluded.air_date,
    still_path = excluded.still_path,
    runtime = excluded.runtime,
    vote_average = excluded.vote_average,
    vote_count = excluded.vote_count;

  return p_show_id;
end;
$$;

revoke execute on function public.refresh_show_with_episodes from public;
grant execute on function public.refresh_show_with_episodes to authenticated;
```

- [ ] **Step 2: Apply the migration to the local stack**

Run: `pnpm db:reset`
Expected: output ends with the migration list including
`20260710000000_add_vote_average_to_shows_and_episodes.sql` and no errors. (This requires the local Supabase stack to be running — `pnpm db:start` first if it isn't.)

- [ ] **Step 3: Regenerate TypeScript types**

Run: `pnpm db:types`
Expected: `src/lib/supabase/database.types.ts` changes. Verify with
`git diff src/lib/supabase/database.types.ts` that `shows` and `episodes`
Row/Insert/Update types each gained `vote_average: number | null` and
`vote_count: number | null`.

- [ ] **Step 4: Fix the one hand-written `Episode` fixture**

`src/lib/library/catch-up.test.ts` builds full `Episode` literals via an
`episode()` helper. `Episode` is the generated Row type, so it now has two
new required (nullable) keys. Add them to the base object:

```ts
// src/lib/library/catch-up.test.ts
function episode(overrides: Partial<Episode>): Episode {
  return {
    id: 'ep-default',
    show_id: 'show-1',
    user_id: 'user-1',
    tmdb_episode_id: 0,
    season_number: 1,
    episode_number: 1,
    name: null,
    overview: null,
    air_date: null,
    still_path: null,
    runtime: null,
    vote_average: null,
    vote_count: null,
    ...overrides,
  }
}
```

- [ ] **Step 5: Typecheck and run the full suite**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `pnpm test`
Expected: PASS, no regressions.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20260710000000_add_vote_average_to_shows_and_episodes.sql \
  src/lib/supabase/database.types.ts \
  src/lib/library/catch-up.test.ts
git commit -m "$(cat <<'EOF'
feat: add vote_average/vote_count columns to shows and episodes

Both nullable, no backfill — existing rows populate lazily on next
refresh. add_show_with_episodes and refresh_show_with_episodes gain
matching params; old-signature overloads are dropped first so the two
functions aren't left ambiguous.
EOF
)"
```

---

### Task 4: TMDB client — map `vote_average`/`vote_count`

**Files:**
- Modify: `src/lib/tmdb/types.ts`
- Modify: `src/lib/tmdb/client.ts`
- Modify: `src/lib/tmdb/client.test.ts`

**Interfaces:**
- Produces: `TmdbShowDetails.voteAverage: number | null`, `TmdbShowDetails.voteCount: number | null`, `TmdbEpisode.voteAverage: number | null`, `TmdbEpisode.voteCount: number | null` — used by Task 5 (`to-new-show-input.ts`).

- [ ] **Step 1: Update the failing tests**

In `src/lib/tmdb/client.test.ts`, update the `getShowDetails` "maps show
details" test's mock payload and expectation:

```ts
    it('maps show details, including genre names and season summaries', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({
          id: 1399,
          name: 'Show Name',
          overview: 'A show.',
          poster_path: '/poster.jpg',
          backdrop_path: '/backdrop.jpg',
          status: 'Ended',
          first_air_date: '2011-04-17',
          genres: [
            { id: 10765, name: 'Sci-Fi & Fantasy' },
            { id: 18, name: 'Drama' },
          ],
          seasons: [
            { season_number: 0, episode_count: 2 },
            { season_number: 1, episode_count: 10 },
          ],
          vote_average: 8.4,
          vote_count: 21000,
        }),
      )

      const show = await getShowDetails(1399)

      expect(show).toEqual({
        id: 1399,
        name: 'Show Name',
        overview: 'A show.',
        posterPath: '/poster.jpg',
        backdropPath: '/backdrop.jpg',
        status: 'Ended',
        firstAirDate: '2011-04-17',
        genres: ['Sci-Fi & Fantasy', 'Drama'],
        seasons: [
          { seasonNumber: 0, episodeCount: 2 },
          { seasonNumber: 1, episodeCount: 10 },
        ],
        voteAverage: 8.4,
        voteCount: 21000,
      })
    })
```

And the `getSeasonDetails` "maps season episodes" test:

```ts
    it('maps season episodes to the domain shape', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({
          season_number: 1,
          episodes: [
            {
              id: 63056,
              season_number: 1,
              episode_number: 1,
              name: 'Winter Is Coming',
              overview: 'The first episode.',
              air_date: '2011-04-17',
              still_path: '/still.jpg',
              runtime: 62,
              vote_average: 8.1,
              vote_count: 320,
            },
          ],
        }),
      )

      const season = await getSeasonDetails(1399, 1)

      expect(season).toEqual({
        seasonNumber: 1,
        episodes: [
          {
            id: 63056,
            seasonNumber: 1,
            episodeNumber: 1,
            name: 'Winter Is Coming',
            overview: 'The first episode.',
            airDate: '2011-04-17',
            stillPath: '/still.jpg',
            runtime: 62,
            voteAverage: 8.1,
            voteCount: 320,
          },
        ],
      })
    })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test -- client.test.ts`
Expected: FAIL — the two updated `toEqual` assertions fail because
`voteAverage`/`voteCount` are missing from the actual output.

- [ ] **Step 3: Implement the mapping**

In `src/lib/tmdb/types.ts`:

```ts
export interface TmdbShowDetails {
  id: number
  name: string
  overview: string | null
  posterPath: string | null
  backdropPath: string | null
  status: string | null
  firstAirDate: string | null
  genres: string[]
  seasons: TmdbSeasonSummary[]
  voteAverage: number | null
  voteCount: number | null
}

export interface TmdbEpisode {
  id: number
  seasonNumber: number
  episodeNumber: number
  name: string | null
  overview: string | null
  airDate: string | null
  stillPath: string | null
  runtime: number | null
  voteAverage: number | null
  voteCount: number | null
}
```

In `src/lib/tmdb/client.ts`, update the raw response interfaces:

```ts
interface RawShowDetailsResponse {
  id: number
  name: string
  overview: string | null
  poster_path: string | null
  backdrop_path: string | null
  status: string | null
  first_air_date: string | null
  genres: { id: number; name: string }[]
  seasons: { season_number: number; episode_count: number }[]
  vote_average: number
  vote_count: number
}

interface RawSeasonDetailsResponse {
  season_number: number
  episodes: {
    id: number
    season_number: number
    episode_number: number
    name: string | null
    overview: string | null
    air_date: string | null
    still_path: string | null
    runtime: number | null
    vote_average: number
    vote_count: number
  }[]
}
```

Update `getShowDetails`'s return:

```ts
export async function getShowDetails(tmdbId: number): Promise<TmdbShowDetails> {
  const data = await tmdbFetch<RawShowDetailsResponse>(`/tv/${tmdbId}`)
  return {
    id: data.id,
    name: data.name,
    overview: data.overview,
    posterPath: data.poster_path,
    backdropPath: data.backdrop_path,
    status: data.status,
    firstAirDate: orNull(data.first_air_date),
    genres: data.genres.map((genre) => genre.name),
    seasons: data.seasons.map(
      (season): TmdbSeasonSummary => ({
        seasonNumber: season.season_number,
        episodeCount: season.episode_count,
      }),
    ),
    voteAverage: data.vote_average ?? null,
    voteCount: data.vote_count ?? null,
  }
}
```

Update `getSeasonDetails`'s episode mapping:

```ts
export async function getSeasonDetails(
  tmdbId: number,
  seasonNumber: number,
): Promise<TmdbSeasonDetails> {
  const data = await tmdbFetch<RawSeasonDetailsResponse>(
    `/tv/${tmdbId}/season/${seasonNumber}`,
  )
  return {
    seasonNumber: data.season_number,
    episodes: data.episodes.map(
      (episode): TmdbEpisode => ({
        id: episode.id,
        seasonNumber: episode.season_number,
        episodeNumber: episode.episode_number,
        name: episode.name,
        overview: episode.overview,
        airDate: orNull(episode.air_date),
        stillPath: episode.still_path,
        runtime: episode.runtime,
        voteAverage: episode.vote_average ?? null,
        voteCount: episode.vote_count ?? null,
      }),
    ),
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test -- client.test.ts`
Expected: PASS (all `tmdb client` tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/tmdb/types.ts src/lib/tmdb/client.ts src/lib/tmdb/client.test.ts
git commit -m "$(cat <<'EOF'
feat: map vote_average/vote_count from TMDB show and episode responses

Both fields are already present in payloads from endpoints the app
calls today (/tv/{id}, /tv/{id}/season/{n}) — no new request added.
EOF
)"
```

---

### Task 5: Thread ratings through `NewShowInput`/`NewEpisodeInput`

**Files:**
- Modify: `src/lib/library/types.ts`
- Modify: `src/lib/tmdb/to-new-show-input.ts`
- Modify: `src/lib/tmdb/to-new-show-input.test.ts`

**Interfaces:**
- Consumes: `TmdbShowDetails`, `TmdbEpisode` from Task 4.
- Produces: `NewShowInput.voteAverage?: number | null`, `NewShowInput.voteCount?: number | null`, `NewEpisodeInput.voteAverage?: number | null`, `NewEpisodeInput.voteCount?: number | null` — used by Task 6 (`add-show.ts`, `refresh-show.ts`). **Optional**, per the Global Constraints note — do not make required.

- [ ] **Step 1: Update the failing tests**

In `src/lib/tmdb/to-new-show-input.test.ts`, update the fixtures and add
rating assertions:

```ts
const show: TmdbShowDetails = {
  id: 1399,
  name: 'Show Name',
  overview: 'A show.',
  posterPath: '/poster.jpg',
  backdropPath: '/backdrop.jpg',
  status: 'Ended',
  firstAirDate: '2011-04-17',
  genres: ['Drama'],
  seasons: [
    { seasonNumber: 0, episodeCount: 1 },
    { seasonNumber: 1, episodeCount: 2 },
  ],
  voteAverage: 8.4,
  voteCount: 21000,
}

const seasons: TmdbSeasonDetails[] = [
  {
    seasonNumber: 0,
    episodes: [
      {
        id: 900,
        seasonNumber: 0,
        episodeNumber: 1,
        name: 'Special',
        overview: null,
        airDate: '2011-04-01',
        stillPath: null,
        runtime: 10,
        voteAverage: 0,
        voteCount: 0,
      },
    ],
  },
  {
    seasonNumber: 1,
    episodes: [
      {
        id: 1,
        seasonNumber: 1,
        episodeNumber: 1,
        name: 'Episode One',
        overview: 'First.',
        airDate: '2011-04-17',
        stillPath: '/still1.jpg',
        runtime: 62,
        voteAverage: 8.1,
        voteCount: 320,
      },
      {
        id: 2,
        seasonNumber: 1,
        episodeNumber: 2,
        name: 'Episode Two',
        overview: 'Second.',
        airDate: '2011-04-24',
        stillPath: '/still2.jpg',
        runtime: 58,
        voteAverage: 7.9,
        voteCount: 280,
      },
    ],
  },
]

describe('buildNewShowInput', () => {
  it('maps show metadata straight through', () => {
    const input = buildNewShowInput(show, seasons)

    expect(input.tmdbId).toBe(1399)
    expect(input.name).toBe('Show Name')
    expect(input.overview).toBe('A show.')
    expect(input.posterPath).toBe('/poster.jpg')
    expect(input.backdropPath).toBe('/backdrop.jpg')
    expect(input.status).toBe('Ended')
    expect(input.firstAirDate).toBe('2011-04-17')
    expect(input.genres).toEqual(['Drama'])
    expect(input.voteAverage).toBe(8.4)
    expect(input.voteCount).toBe(21000)
  })

  it('flattens every season, including season 0, into one episode list', () => {
    const input = buildNewShowInput(show, seasons)

    expect(input.episodes).toHaveLength(3)
    expect(input.episodes.map((e) => [e.seasonNumber, e.episodeNumber])).toEqual([
      [0, 1],
      [1, 1],
      [1, 2],
    ])
  })

  it('maps episode fields with tmdbEpisodeId taken from the TMDB episode id', () => {
    const input = buildNewShowInput(show, seasons)

    expect(input.episodes[1]).toEqual({
      tmdbEpisodeId: 1,
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'Episode One',
      overview: 'First.',
      airDate: '2011-04-17',
      stillPath: '/still1.jpg',
      runtime: 62,
      voteAverage: 8.1,
      voteCount: 320,
    })
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test -- to-new-show-input`
Expected: FAIL — `input.voteAverage`/`input.voteCount` are `undefined`,
and the episode `toEqual` is missing the two keys.

- [ ] **Step 3: Implement**

`src/lib/library/types.ts` — add the two optional fields to both
interfaces:

```ts
export interface NewEpisodeInput {
  tmdbEpisodeId: number
  seasonNumber: number
  episodeNumber: number
  name: string | null
  overview: string | null
  airDate: string | null
  stillPath: string | null
  runtime: number | null
  voteAverage?: number | null
  voteCount?: number | null
}

export interface NewShowInput {
  tmdbId: number
  name: string
  overview: string | null
  posterPath: string | null
  backdropPath: string | null
  status: string | null
  firstAirDate: string | null
  genres: string[]
  voteAverage?: number | null
  voteCount?: number | null
  episodes: NewEpisodeInput[]
}
```

`src/lib/tmdb/to-new-show-input.ts`:

```ts
export function buildNewShowInput(
  show: TmdbShowDetails,
  seasons: TmdbSeasonDetails[],
): NewShowInput {
  const episodes: NewEpisodeInput[] = seasons.flatMap((season) =>
    season.episodes.map(
      (episode): NewEpisodeInput => ({
        tmdbEpisodeId: episode.id,
        seasonNumber: episode.seasonNumber,
        episodeNumber: episode.episodeNumber,
        name: episode.name,
        overview: episode.overview,
        airDate: episode.airDate,
        stillPath: episode.stillPath,
        runtime: episode.runtime,
        voteAverage: episode.voteAverage,
        voteCount: episode.voteCount,
      }),
    ),
  )

  return {
    tmdbId: show.id,
    name: show.name,
    overview: show.overview,
    posterPath: show.posterPath,
    backdropPath: show.backdropPath,
    status: show.status,
    firstAirDate: show.firstAirDate,
    genres: show.genres,
    voteAverage: show.voteAverage,
    voteCount: show.voteCount,
    episodes,
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass, then the full suite**

Run: `pnpm test -- to-new-show-input`
Expected: PASS.

Run: `pnpm test`
Expected: PASS, no regressions (confirms the 14 existing `NewShowInput`
fixtures across the test suite still compile and pass, since the new
fields are optional).

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/types.ts src/lib/tmdb/to-new-show-input.ts \
  src/lib/tmdb/to-new-show-input.test.ts
git commit -m "$(cat <<'EOF'
feat: thread vote_average/vote_count through NewShowInput

Optional fields — buildNewShowInput always supplies them from TMDB,
but the many hand-written NewShowInput test fixtures elsewhere don't
need to care and default to null via addShow/refreshShow.
EOF
)"
```

---

### Task 6: Persist ratings via `addShow`/`refreshShow`

**Files:**
- Modify: `src/lib/library/add-show.ts`
- Modify: `src/lib/library/add-show.test.ts`
- Modify: `src/lib/library/refresh-show.ts`
- Modify: `src/lib/library/refresh-show.test.ts`

**Interfaces:**
- Consumes: `NewShowInput`/`NewEpisodeInput.voteAverage`/`voteCount` from Task 5; `p_vote_average`/`p_vote_count` RPC params from Task 3.
- Produces: `Show.vote_average`/`vote_count`, `Episode.vote_average`/`vote_count` populated in the DB — used by Task 7–9 (display).

- [ ] **Step 1: Write the failing tests**

Append to `src/lib/library/add-show.test.ts` (inside the existing
`describe('addShow', ...)` block, after the last `it`):

```ts
  it('stores vote_average and vote_count for the show and its episodes', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const ratedShow: NewShowInput = {
      ...sampleShow,
      tmdbId: 55555,
      voteAverage: 8.4,
      voteCount: 21000,
      episodes: sampleShow.episodes.map((episode) => ({
        ...episode,
        voteAverage: 7.9,
        voteCount: 340,
      })),
    }

    const show = await addShow(testUser.supabase, ratedShow)

    expect(show.vote_average).toBe(8.4)
    expect(show.vote_count).toBe(21000)

    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('*')
      .eq('show_id', show.id)

    expect(
      episodes?.every(
        (episode) => episode.vote_average === 7.9 && episode.vote_count === 340,
      ),
    ).toBe(true)
  })
```

Append to `src/lib/library/refresh-show.test.ts` (inside the existing
`describe('refreshShow', ...)` block, after the last `it`):

```ts
  it('updates vote_average and vote_count on refresh', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const added = await addShow(testUser.supabase, originalShow)

    const refreshed = await refreshShow(testUser.supabase, added.id, {
      ...originalShow,
      voteAverage: 9.1,
      voteCount: 5000,
      episodes: originalShow.episodes.map((episode) => ({
        ...episode,
        voteAverage: 8.8,
        voteCount: 120,
      })),
    })

    expect(refreshed.vote_average).toBe(9.1)
    expect(refreshed.vote_count).toBe(5000)

    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('*')
      .eq('show_id', added.id)

    expect(episodes?.[0].vote_average).toBe(8.8)
    expect(episodes?.[0].vote_count).toBe(120)
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test -- add-show.test.ts refresh-show.test.ts`
Expected: FAIL — RPC call rejects with a Postgres error, since
`add_show_with_episodes`/`refresh_show_with_episodes` (already updated in
Task 3 to require `p_vote_average`/`p_vote_count`) aren't yet being passed
those params by the TypeScript callers.

- [ ] **Step 3: Implement**

`src/lib/library/add-show.ts`:

```ts
export async function addShow(
  supabase: SupabaseClient<Database>,
  input: NewShowInput,
): Promise<Show> {
  const { data: showId, error: rpcError } = await supabase.rpc(
    'add_show_with_episodes',
    {
      p_tmdb_id: input.tmdbId,
      p_name: input.name,
      // generated Args type doesn't reflect that these Postgres params accept null
      p_overview: input.overview as string,
      p_poster_path: input.posterPath as string,
      p_backdrop_path: input.backdropPath as string,
      p_status: input.status as string,
      p_first_air_date: input.firstAirDate as string,
      p_genres: input.genres,
      p_vote_average: (input.voteAverage ?? null) as number,
      p_vote_count: (input.voteCount ?? null) as number,
      p_episodes: input.episodes.map((episode) => ({
        tmdb_episode_id: episode.tmdbEpisodeId,
        season_number: episode.seasonNumber,
        episode_number: episode.episodeNumber,
        name: episode.name,
        overview: episode.overview,
        air_date: episode.airDate,
        still_path: episode.stillPath,
        runtime: episode.runtime,
        vote_average: episode.voteAverage ?? null,
        vote_count: episode.voteCount ?? null,
      })),
    },
  )

  if (rpcError || !showId) {
    throw new Error(`Failed to add show: ${rpcError?.message}`)
  }

  const { data: show, error: fetchError } = await supabase
    .from('shows')
    .select('*')
    .eq('id', showId)
    .single()

  if (fetchError || !show) {
    throw new Error(`Failed to load newly added show: ${fetchError?.message}`)
  }

  return show
}
```

`src/lib/library/refresh-show.ts`:

```ts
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
    p_vote_average: (input.voteAverage ?? null) as number,
    p_vote_count: (input.voteCount ?? null) as number,
    p_episodes: input.episodes.map((episode) => ({
      tmdb_episode_id: episode.tmdbEpisodeId,
      season_number: episode.seasonNumber,
      episode_number: episode.episodeNumber,
      name: episode.name,
      overview: episode.overview,
      air_date: episode.airDate,
      still_path: episode.stillPath,
      runtime: episode.runtime,
      vote_average: episode.voteAverage ?? null,
      vote_count: episode.voteCount ?? null,
    })),
  })

  if (rpcError) {
    throw new Error(`Failed to refresh show: ${rpcError.message}`)
  }

  await reconcileWatchStatusAfterRefresh(supabase, showId)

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

- [ ] **Step 4: Run the tests to verify they pass, then the full suite**

Run: `pnpm test -- add-show.test.ts refresh-show.test.ts`
Expected: PASS.

Run: `pnpm test`
Expected: PASS, no regressions.

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/add-show.ts src/lib/library/add-show.test.ts \
  src/lib/library/refresh-show.ts src/lib/library/refresh-show.test.ts
git commit -m "$(cat <<'EOF'
feat: persist vote_average/vote_count via add and refresh

Both RPC calls now pass the two rating fields through (defaulting to
null when a caller omits them), completing the pipeline from TMDB
response to stored row.
EOF
)"
```

---

### Task 7: Show detail page — rating badge

**Files:**
- Modify: `src/app/show/[tmdbId]/page.tsx`

**Interfaces:**
- Consumes: `show.vote_average: number | null`, `show.vote_count: number | null` (from the `Show` Row type, populated by Task 6).

- [ ] **Step 1: Add the badge**

Replace:

```tsx
          <div className="pb-1">
            <h1 className="font-serif text-[26px] leading-[1.05] text-primary">{show.name}</h1>
            <p className="mt-1 text-xs text-secondary">
              {show.first_air_date ? show.first_air_date.slice(0, 4) : 'Unknown year'}
              {show.genres.length > 0 ? ` · ${show.genres.join(', ')}` : ''}
            </p>
          </div>
```

with:

```tsx
          <div className="pb-1">
            <h1 className="font-serif text-[26px] leading-[1.05] text-primary">{show.name}</h1>
            <p className="mt-1 text-xs text-secondary">
              {show.vote_count && show.vote_count > 0 ? (
                <span className="text-gold">★ {show.vote_average?.toFixed(1)} · </span>
              ) : null}
              {show.first_air_date ? show.first_air_date.slice(0, 4) : 'Unknown year'}
              {show.genres.length > 0 ? ` · ${show.genres.join(', ')}` : ''}
            </p>
          </div>
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manual verification**

Run `pnpm db:reset` if you haven't since Task 3 landed, then `pnpm dev`
and open a show you've refreshed since this feature shipped (use the
refresh button on its detail page if it predates the migration — its
`vote_count` will be `null`/`0` until then). Confirm the `★ 8.4 ·` style
badge appears before the year, gold-colored, and is absent for shows with
no rating yet. Stop the dev server after checking.

- [ ] **Step 4: Commit**

```bash
git add "src/app/show/[tmdbId]/page.tsx"
git commit -m "feat: show TMDB rating on the show detail page"
```

---

### Task 8: Library card — rating badge

**Files:**
- Modify: `src/app/library/page.tsx`

**Interfaces:**
- Consumes: `show.vote_average: number | null`, `show.vote_count: number | null`.

- [ ] **Step 1: Add the badge**

Replace:

```tsx
                  <span
                    className="absolute top-2.5 left-2.5 rounded-full px-2 py-0.5 text-[10px] font-semibold text-gold backdrop-blur-sm"
                    style={{ background: 'rgba(25,22,16,.7)' }}
                  >
                    {progressPercent}%
                  </span>
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
                    <div className="h-full bg-gold" style={{ width: `${progressPercent}%` }} />
                  </div>
                  <RemoveCardButton showId={show.id} name={show.name} />
                  <FavouriteCardButton showId={show.id} isFavourite={show.is_favourite} />
```

with:

```tsx
                  <span
                    className="absolute top-2.5 left-2.5 rounded-full px-2 py-0.5 text-[10px] font-semibold text-gold backdrop-blur-sm"
                    style={{ background: 'rgba(25,22,16,.7)' }}
                  >
                    {progressPercent}%
                  </span>
                  {show.vote_count && show.vote_count > 0 ? (
                    <span
                      className="absolute bottom-2.5 left-2.5 rounded-full px-2 py-0.5 text-[10px] font-semibold text-gold backdrop-blur-sm"
                      style={{ background: 'rgba(25,22,16,.7)' }}
                    >
                      ★ {show.vote_average?.toFixed(1)}
                    </span>
                  ) : null}
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
                    <div className="h-full bg-gold" style={{ width: `${progressPercent}%` }} />
                  </div>
                  <RemoveCardButton showId={show.id} name={show.name} />
                  <FavouriteCardButton showId={show.id} isFavourite={show.is_favourite} />
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manual verification**

Run: `pnpm dev`, open `/library`. Confirm the bottom-left rating badge
shows on posters for shows with a rating, sits above the 1px progress
strip without overlapping it, and is absent for shows without one. Stop
the dev server after checking.

- [ ] **Step 4: Commit**

```bash
git add src/app/library/page.tsx
git commit -m "feat: show TMDB rating badge on library cards"
```

---

### Task 9: Seasons accordion — per-episode rating

**Files:**
- Modify: `src/app/show/[tmdbId]/seasons-accordion.tsx`

**Interfaces:**
- Consumes: `episode.vote_average: number | null`, `episode.vote_count: number | null`.

- [ ] **Step 1: Add the rating**

Replace:

```tsx
                        <span className="text-[11px] text-faint">{episode.air_date ?? 'Unknown'}</span>
```

with:

```tsx
                        <span className="text-[11px] text-faint">
                          {episode.vote_count && episode.vote_count > 0
                            ? `★ ${episode.vote_average?.toFixed(1)} · `
                            : ''}
                          {episode.air_date ?? 'Unknown'}
                        </span>
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manual verification**

Run: `pnpm dev`, open a show, expand a season. Confirm aired episodes with
votes show `★ 8.1 · 2011-04-17` style text, and unaired/unvoted episodes
just show the date, matching the rest of the row's `text-faint` styling.
Stop the dev server after checking.

- [ ] **Step 4: Commit**

```bash
git add "src/app/show/[tmdbId]/seasons-accordion.tsx"
git commit -m "feat: show TMDB rating per episode in the seasons accordion"
```

---

## Post-implementation

Run `pnpm lint` and `pnpm test` once more at the end to confirm the full
tree is clean before considering this done.
