# Phase 3 — TMDB Client, Search & Add Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the typed TMDB client, a `/search` page backed by a debounced search Route Handler, and an add-to-library Server Action — so a user can search TMDB and add a show, landing a full snapshot (show + episodes) in Supabase via the Phase 2 library service.

**Architecture:** The TMDB client (`src/lib/tmdb/client.ts`) is a small server-only module that wraps three TMDB v3 endpoints (`/search/tv`, `/tv/{id}`, `/tv/{id}/season/{n}`) and maps their snake_case JSON to typed camelCase domain objects — callers never see raw TMDB shapes. A pure mapping function (`buildNewShowInput`) bridges the TMDB client's output to the Phase 2 library service's `NewShowInput` — this is "the one place the TMDB client and library service meet," per the design doc. The search page is a Client Component (it needs debounce state) that calls a `GET /api/search` Route Handler; the handler calls TMDB server-side (key never reaches the browser) and cross-references results against the user's library so the UI can mark shows already added. Clicking "Add" invokes a Server Action that fetches the show + every season's episodes from TMDB in parallel, builds one `NewShowInput`, and calls the existing `addShow()` (Task 2 of Phase 2), which snapshots everything through one atomic Postgres function. Because `addShow()` is only called once fully-formed input is assembled, a TMDB failure mid-fetch never reaches the database — there is nothing to roll back.

**Tech Stack:** TMDB REST API v3 (`api_key` query param auth), Next.js Route Handlers, Next.js Server Actions, `next/image` with `remotePatterns`, Vitest (mocked `fetch` for the TMDB client — no live calls), existing Phase 2 library service and Supabase clients.

## Global Constraints

- **Next.js is a modified build with breaking changes.** Verify APIs against `node_modules/next/dist/docs/` and via the `context7` MCP server. This phase touches Route Handlers, Server Actions, and `next/image` — all confirmed against `node_modules/next/dist/docs/01-app/` during planning (Route Handlers: `01-getting-started/15-route-handlers.md`; Server Actions: `02-guides/server-actions.md`; images: `03-api-reference/05-config/01-next-config-js/images.md`).
- **Package manager is pnpm.** Use `pnpm` for every install/script.
- **Path alias:** `@/*` → `./src/*` (from `tsconfig.json`).
- **Git identity for all commits in this repo:** name `brunoteo`, email `brunoteo@hotmail.it`. Already configured locally; do not change it.
- **TMDB calls happen server-side only.** The API key (`TMDB_API_KEY`, no `NEXT_PUBLIC_` prefix) must never be read from a Client Component or bundled into client JS. Only `src/lib/tmdb/client.ts` and server-only files (Route Handlers, Server Actions) import it.
- **TMDB data strategy: snapshot on add.** Show metadata + full episode list are copied into Supabase when a show is added; TMDB is touched only for search and add (refresh is Phase 4).
- **Single-user model:** every Supabase call goes through an authenticated client; RLS (already in place from Phase 2) scopes all reads/writes to `auth.uid()`.
- **This phase does not build the show detail page** (`/show/[tmdbId]` is Phase 4) — after a successful add, the search page shows an "Added" state in place; it does not navigate anywhere that doesn't exist yet.
- **Testing scope, per the design doc:** the TMDB client is unit-tested with mocked HTTP (fixture JSON, no live calls); the pure TMDB→library mapping function is unit-tested directly. The Route Handler, Server Action, and page are integration glue between TMDB (external network) and Next.js request context — consistent with Phase 1's `login`/`actions.ts` (also untested), these are verified by running the dev server and exercising the feature in the browser, not by automated tests.

---

## File structure for this phase

- Create `src/lib/tmdb/types.ts` — domain types: `TmdbSearchResult`, `TmdbShowDetails`, `TmdbSeasonSummary`, `TmdbSeasonDetails`, `TmdbEpisode`.
- Create `src/lib/tmdb/image.ts` — `tmdbImageUrl()` + `TMDB_IMAGE_BASE_URL`. Pure string helper, no env access — safe to import from Client Components.
- Create `src/lib/tmdb/client.ts` — `searchShows()`, `getShowDetails()`, `getSeasonDetails()`. Server-only: reads `TMDB_API_KEY`.
- Create `src/lib/tmdb/client.test.ts` — mocked-`fetch` unit tests.
- Create `src/lib/tmdb/to-new-show-input.ts` — `buildNewShowInput()`, the pure TMDB → `NewShowInput` mapping.
- Create `src/lib/tmdb/to-new-show-input.test.ts` — unit tests (no network, no DB).
- Modify `.env.example` — document `TMDB_API_KEY`.
- Modify `next.config.ts` — allowlist `image.tmdb.org` via `images.remotePatterns`.
- Create `src/app/api/search/route.ts` — `GET` handler: TMDB search + library cross-reference.
- Create `src/app/search/actions.ts` — `addShowToLibrary()` Server Action.
- Create `src/app/search/search-form.tsx` — Client Component: debounced input, results grid, Add button wiring.
- Create `src/app/search/page.tsx` — thin Server Component wrapper that renders `SearchForm`.
- Modify `src/app/page.tsx` — add a link to `/search` from the dashboard.

---

## Task 1: TMDB client — types, image helper, typed fetch wrapper

**Files:**
- Create: `src/lib/tmdb/types.ts`
- Create: `src/lib/tmdb/image.ts`
- Create: `src/lib/tmdb/client.ts`
- Test: `src/lib/tmdb/client.test.ts`
- Modify: `.env.example`
- Modify: `next.config.ts`

**Interfaces:**
- Consumes: nothing (first task of the phase).
- Produces: `searchShows(query: string): Promise<TmdbSearchResult[]>`, `getShowDetails(tmdbId: number): Promise<TmdbShowDetails>`, `getSeasonDetails(tmdbId: number, seasonNumber: number): Promise<TmdbSeasonDetails>`, `tmdbImageUrl(path: string | null, size?: TmdbImageSize): string | null`. Consumed by Task 2 (`buildNewShowInput`), Task 3 (Route Handler), Task 4 (Server Action), and Task 5 (`tmdbImageUrl` only, from the Client Component).

- [ ] **Step 1: Write `src/lib/tmdb/types.ts`**

```ts
export interface TmdbSearchResult {
  id: number
  name: string
  overview: string | null
  posterPath: string | null
  firstAirDate: string | null
}

export interface TmdbSeasonSummary {
  seasonNumber: number
  episodeCount: number
}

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
}

export interface TmdbSeasonDetails {
  seasonNumber: number
  episodes: TmdbEpisode[]
}
```

- [ ] **Step 2: Write `src/lib/tmdb/image.ts`**

```ts
export const TMDB_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p'

export type TmdbImageSize = 'w200' | 'w342' | 'w500' | 'original'

export function tmdbImageUrl(
  path: string | null,
  size: TmdbImageSize = 'w342',
): string | null {
  if (!path) return null
  return `${TMDB_IMAGE_BASE_URL}/${size}${path}`
}
```

- [ ] **Step 3: Write the failing tests for the fetch client**

```ts
// src/lib/tmdb/client.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { searchShows, getShowDetails, getSeasonDetails } from './client'

const okResponse = (body: unknown) =>
  ({ ok: true, status: 200, statusText: 'OK', json: async () => body }) as Response

const errorResponse = (status: number, statusText: string) =>
  ({ ok: false, status, statusText, json: async () => ({}) }) as Response

describe('tmdb client', () => {
  beforeEach(() => {
    vi.stubEnv('TMDB_API_KEY', 'test-key')
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  describe('searchShows', () => {
    it('maps TMDB search results to the domain shape', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({
          page: 1,
          total_pages: 1,
          total_results: 1,
          results: [
            {
              id: 1399,
              name: 'Show Name',
              overview: 'A show.',
              poster_path: '/poster.jpg',
              first_air_date: '2011-04-17',
            },
          ],
        }),
      )

      const results = await searchShows('show name')

      expect(results).toEqual([
        {
          id: 1399,
          name: 'Show Name',
          overview: 'A show.',
          posterPath: '/poster.jpg',
          firstAirDate: '2011-04-17',
        },
      ])
    })

    it('sends the query and api key as query params', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({ page: 1, total_pages: 0, total_results: 0, results: [] }),
      )

      await searchShows('dune')

      const requestedUrl = vi.mocked(fetch).mock.calls[0][0] as URL
      expect(requestedUrl.toString()).toContain('/search/tv')
      expect(requestedUrl.searchParams.get('query')).toBe('dune')
      expect(requestedUrl.searchParams.get('api_key')).toBe('test-key')
    })

    it('throws when TMDB_API_KEY is not set', async () => {
      vi.stubEnv('TMDB_API_KEY', '')

      await expect(searchShows('dune')).rejects.toThrow(
        'Missing required env var: TMDB_API_KEY',
      )
    })

    it('throws when TMDB responds with an error status', async () => {
      vi.mocked(fetch).mockResolvedValue(errorResponse(404, 'Not Found'))

      await expect(searchShows('dune')).rejects.toThrow(/404/)
    })
  })

  describe('getShowDetails', () => {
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
      })
    })
  })

  describe('getSeasonDetails', () => {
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
          },
        ],
      })
    })
  })
})
```

- [ ] **Step 4: Run the tests to verify they fail**

Run: `pnpm test -- src/lib/tmdb/client.test.ts`
Expected: FAIL — `./client` has no exported member `searchShows` (module doesn't exist yet).

- [ ] **Step 5: Write `src/lib/tmdb/client.ts`**

```ts
import type {
  TmdbEpisode,
  TmdbSearchResult,
  TmdbSeasonDetails,
  TmdbSeasonSummary,
  TmdbShowDetails,
} from './types'

const TMDB_API_BASE_URL = 'https://api.themoviedb.org/3'

interface RawSearchResponse {
  results: {
    id: number
    name: string
    overview: string | null
    poster_path: string | null
    first_air_date: string | null
  }[]
}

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
  }[]
}

function requireApiKey(): string {
  const key = process.env.TMDB_API_KEY
  if (!key) {
    throw new Error('Missing required env var: TMDB_API_KEY')
  }
  return key
}

async function tmdbFetch<T>(
  path: string,
  params: Record<string, string> = {},
): Promise<T> {
  const url = new URL(`${TMDB_API_BASE_URL}${path}`)
  url.searchParams.set('api_key', requireApiKey())
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value)
  }

  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(
      `TMDB request failed: ${res.status} ${res.statusText} (${path})`,
    )
  }
  return res.json() as Promise<T>
}

export async function searchShows(query: string): Promise<TmdbSearchResult[]> {
  const data = await tmdbFetch<RawSearchResponse>('/search/tv', { query })
  return data.results.map((result) => ({
    id: result.id,
    name: result.name,
    overview: result.overview,
    posterPath: result.poster_path,
    firstAirDate: result.first_air_date,
  }))
}

export async function getShowDetails(tmdbId: number): Promise<TmdbShowDetails> {
  const data = await tmdbFetch<RawShowDetailsResponse>(`/tv/${tmdbId}`)
  return {
    id: data.id,
    name: data.name,
    overview: data.overview,
    posterPath: data.poster_path,
    backdropPath: data.backdrop_path,
    status: data.status,
    firstAirDate: data.first_air_date,
    genres: data.genres.map((genre) => genre.name),
    seasons: data.seasons.map(
      (season): TmdbSeasonSummary => ({
        seasonNumber: season.season_number,
        episodeCount: season.episode_count,
      }),
    ),
  }
}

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
        airDate: episode.air_date,
        stillPath: episode.still_path,
        runtime: episode.runtime,
      }),
    ),
  }
}
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `pnpm test -- src/lib/tmdb/client.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 7: Document the env var in `.env.example`**

Add to `.env.example`:

```
# TMDB — from https://www.themoviedb.org/settings/api (v3 auth "API Key")
TMDB_API_KEY=your-tmdb-v3-api-key
```

This is picked up by `.gitignore`'s existing `!.env.example` exception — no `.gitignore` change needed.

- [ ] **Step 8: Human step — add the real key locally**

Add `TMDB_API_KEY=<your real key>` to `.env.local` (gitignored, not committed). Get a key from https://www.themoviedb.org/settings/api if you don't have one. Required before Task 5's manual browser verification.

- [ ] **Step 9: Allowlist TMDB images in `next.config.ts`**

```ts
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [new URL('https://image.tmdb.org/t/p/**')],
  },
}

export default nextConfig
```

- [ ] **Step 10: Commit**

```bash
git add src/lib/tmdb/types.ts src/lib/tmdb/image.ts src/lib/tmdb/client.ts src/lib/tmdb/client.test.ts .env.example next.config.ts
git commit -m "feat: add typed TMDB client (search, show details, season details)"
```

---

## Task 2: TMDB → library mapping (`buildNewShowInput`)

**Files:**
- Create: `src/lib/tmdb/to-new-show-input.ts`
- Test: `src/lib/tmdb/to-new-show-input.test.ts`

**Interfaces:**
- Consumes: `TmdbShowDetails`, `TmdbSeasonDetails` (Task 1); `NewShowInput`, `NewEpisodeInput` (`src/lib/library/types.ts`, Phase 2).
- Produces: `buildNewShowInput(show: TmdbShowDetails, seasons: TmdbSeasonDetails[]): NewShowInput`. Consumed by Task 4's Server Action.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/tmdb/to-new-show-input.test.ts
import { describe, it, expect } from 'vitest'
import { buildNewShowInput } from './to-new-show-input'
import type { TmdbShowDetails, TmdbSeasonDetails } from './types'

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
    })
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/lib/tmdb/to-new-show-input.test.ts`
Expected: FAIL — `./to-new-show-input` has no exported member `buildNewShowInput`.

- [ ] **Step 3: Write `src/lib/tmdb/to-new-show-input.ts`**

```ts
import type { NewEpisodeInput, NewShowInput } from '@/lib/library/types'
import type { TmdbSeasonDetails, TmdbShowDetails } from './types'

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
    episodes,
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- src/lib/tmdb/to-new-show-input.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/tmdb/to-new-show-input.ts src/lib/tmdb/to-new-show-input.test.ts
git commit -m "feat: map TMDB show + season details to library NewShowInput"
```

---

## Task 3: Search Route Handler (`GET /api/search`)

**Files:**
- Create: `src/app/api/search/route.ts`

**Interfaces:**
- Consumes: `searchShows` (Task 1); `createClient` from `@/lib/supabase/server` (Phase 1, async factory).
- Produces: `GET /api/search?q=<query>` → `{ results: SearchResultItem[] }` where `SearchResultItem = { tmdbId: number; name: string; overview: string | null; posterPath: string | null; firstAirDate: string | null; inLibrary: boolean }`. `SearchResultItem` is exported as a `type`-only export for Task 5 to import without pulling in server code. Consumed by Task 5's `SearchForm`.

- [ ] **Step 1: Write `src/app/api/search/route.ts`**

```ts
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { searchShows } from '@/lib/tmdb/client'

export interface SearchResultItem {
  tmdbId: number
  name: string
  overview: string | null
  posterPath: string | null
  firstAirDate: string | null
  inLibrary: boolean
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const query = request.nextUrl.searchParams.get('q')?.trim() ?? ''
  if (!query) {
    return NextResponse.json({ results: [] })
  }

  const [results, supabase] = await Promise.all([
    searchShows(query),
    createClient(),
  ])

  const tmdbIds = results.map((result) => result.id)
  const { data: existing, error } = await supabase
    .from('shows')
    .select('tmdb_id')
    .in('tmdb_id', tmdbIds.length > 0 ? tmdbIds : [-1])

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const inLibraryIds = new Set(existing.map((show) => show.tmdb_id))

  const items: SearchResultItem[] = results.map((result) => ({
    tmdbId: result.id,
    name: result.name,
    overview: result.overview,
    posterPath: result.posterPath,
    firstAirDate: result.firstAirDate,
    inLibrary: inLibraryIds.has(result.id),
  }))

  return NextResponse.json({ results: items })
}
```

`tmdbIds.length > 0 ? tmdbIds : [-1]` guards against `.in('tmdb_id', [])`, which some PostgREST versions treat as "match nothing correctly" but is worth avoiding ambiguity on — `-1` can never match a real TMDB id.

- [ ] **Step 2: Manually verify (automated tests are out of scope per this phase's Global Constraints)**

This is exercised end-to-end in Task 5's manual verification step, once the search page can call it from the browser. No standalone test for this task — see the Global Constraints section for why.

- [ ] **Step 3: Commit**

```bash
git add src/app/api/search/route.ts
git commit -m "feat: add /api/search route handler (TMDB search + library cross-reference)"
```

---

## Task 4: Add-to-library Server Action

**Files:**
- Create: `src/app/search/actions.ts`

**Interfaces:**
- Consumes: `getShowDetails`, `getSeasonDetails` (Task 1); `buildNewShowInput` (Task 2); `addShow` from `@/lib/library/add-show` (Phase 2, `addShow(supabase, input): Promise<Show>`); `createClient` from `@/lib/supabase/server`.
- Produces: `addShowToLibrary(tmdbId: number): Promise<{ showId: string }>`. Consumed by Task 5's `SearchForm`.

- [ ] **Step 1: Write `src/app/search/actions.ts`**

```ts
'use server'

import { revalidatePath } from 'next/cache'
import { addShow } from '@/lib/library/add-show'
import { createClient } from '@/lib/supabase/server'
import { getSeasonDetails, getShowDetails } from '@/lib/tmdb/client'
import { buildNewShowInput } from '@/lib/tmdb/to-new-show-input'

export async function addShowToLibrary(
  tmdbId: number,
): Promise<{ showId: string }> {
  const show = await getShowDetails(tmdbId)
  const seasons = await Promise.all(
    show.seasons.map((season) => getSeasonDetails(tmdbId, season.seasonNumber)),
  )

  const input = buildNewShowInput(show, seasons)

  const supabase = await createClient()
  const added = await addShow(supabase, input)

  revalidatePath('/search')

  return { showId: added.id }
}
```

Season fetches run in parallel via `Promise.all` inside the action (not across separate client-dispatched actions, which Next.js serializes) — safe per the Server Actions guide. If any TMDB call throws, `addShow` is never reached, so no partial show is ever written.

- [ ] **Step 2: Manually verify (automated tests are out of scope per this phase's Global Constraints)**

Exercised end-to-end in Task 5's manual verification step.

- [ ] **Step 3: Commit**

```bash
git add src/app/search/actions.ts
git commit -m "feat: add addShowToLibrary server action"
```

---

## Task 5: Search page — debounced UI, wired to search + add

**Files:**
- Create: `src/app/search/search-form.tsx`
- Create: `src/app/search/page.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `SearchResultItem` (type-only, Task 3); `addShowToLibrary` (Task 4); `tmdbImageUrl` (Task 1).
- Produces: the `/search` page. Nothing downstream in this phase consumes it — it's the milestone deliverable.

- [ ] **Step 1: Write `src/app/search/search-form.tsx`**

```tsx
'use client'

import Image from 'next/image'
import { useEffect, useState, useTransition } from 'react'
import { addShowToLibrary } from './actions'
import { tmdbImageUrl } from '@/lib/tmdb/image'
import type { SearchResultItem } from '@/app/api/search/route'

const DEBOUNCE_MS = 350

export function SearchForm() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResultItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [addedIds, setAddedIds] = useState<Set<number>>(new Set())
  const [addingId, setAddingId] = useState<number | null>(null)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed) {
      setResults([])
      setError(null)
      setLoading(false)
      return
    }

    setLoading(true)
    const controller = new AbortController()

    const timeoutId = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error(`Search failed: ${res.status}`)
        const data: { results: SearchResultItem[] } = await res.json()
        setResults(data.results)
        setError(null)
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError('Search failed. Try again.')
        }
      } finally {
        setLoading(false)
      }
    }, DEBOUNCE_MS)

    return () => {
      clearTimeout(timeoutId)
      controller.abort()
    }
  }, [query])

  function handleAdd(tmdbId: number) {
    setAddingId(tmdbId)
    startTransition(async () => {
      try {
        await addShowToLibrary(tmdbId)
        setAddedIds((prev) => new Set(prev).add(tmdbId))
      } catch {
        setError('Failed to add show. Try again.')
      } finally {
        setAddingId(null)
      }
    })
  }

  return (
    <div className="mx-auto max-w-4xl p-6">
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search TV shows…"
        autoFocus
        className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-neutral-100 outline-none focus:border-neutral-500"
      />

      {loading ? <p className="mt-4 text-neutral-400">Searching…</p> : null}
      {error ? <p className="mt-4 text-red-400">{error}</p> : null}

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {results.map((result) => {
          const alreadyAdded = result.inLibrary || addedIds.has(result.tmdbId)
          const posterUrl = tmdbImageUrl(result.posterPath)

          return (
            <div
              key={result.tmdbId}
              className="flex flex-col overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900"
            >
              <div className="relative aspect-[2/3] bg-neutral-800">
                {posterUrl ? (
                  <Image
                    src={posterUrl}
                    alt={result.name}
                    fill
                    sizes="(max-width: 640px) 50vw, 25vw"
                    className="object-cover"
                  />
                ) : null}
              </div>
              <div className="flex flex-1 flex-col gap-2 p-3">
                <p className="text-sm font-medium text-neutral-100">
                  {result.name}
                </p>
                <p className="text-xs text-neutral-400">
                  {result.firstAirDate?.slice(0, 4) ?? 'Unknown year'}
                </p>
                <button
                  type="button"
                  disabled={alreadyAdded || (isPending && addingId === result.tmdbId)}
                  onClick={() => handleAdd(result.tmdbId)}
                  className="mt-auto rounded-md border border-neutral-700 px-3 py-1.5 text-sm text-neutral-100 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {alreadyAdded
                    ? 'In library'
                    : isPending && addingId === result.tmdbId
                      ? 'Adding…'
                      : 'Add'}
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Write `src/app/search/page.tsx`**

```tsx
import { SearchForm } from './search-form'

export default function SearchPage() {
  return (
    <main className="min-h-screen bg-neutral-950">
      <SearchForm />
    </main>
  )
}
```

- [ ] **Step 3: Add a link to `/search` from the dashboard**

In `src/app/page.tsx`, add a link next to the sign-out form:

```tsx
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { signOut } from './login/actions'

export default async function Home() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-neutral-950 p-6 text-neutral-100">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">TV Series Tracker</h1>
        <p className="mt-2 text-neutral-400">
          Signed in as {user?.email ?? 'unknown'}
        </p>
      </div>

      <Link
        href="/search"
        className="rounded-md bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-white"
      >
        Search shows
      </Link>

      <form action={signOut}>
        <button
          type="submit"
          className="rounded-md border border-neutral-700 px-4 py-2 text-sm hover:bg-neutral-800"
        >
          Sign out
        </button>
      </form>
    </main>
  )
}
```

- [ ] **Step 4: Run the full test suite**

Run: `pnpm test`
Expected: PASS — no regressions from Tasks 1–2's new tests, and Phase 2's tests are untouched.

- [ ] **Step 5: Run typecheck and lint**

```bash
pnpm exec tsc --noEmit
pnpm lint
```

Expected: both clean.

- [ ] **Step 6: Manual end-to-end verification in the browser**

This step is required per project convention (UI changes are verified in a running browser, not just by tests). Prerequisites: local Supabase stack running (`pnpm db:start`), `TMDB_API_KEY` set in `.env.local` (Task 1, Step 8), and Supabase project vars set in `.env.local` (Phase 1).

```bash
pnpm dev
```

Then, signed in as the app's one user:
1. Go to `/`, click "Search shows" → lands on `/search`.
2. Type a show title (e.g. "Breaking Bad"). After ~350ms, a poster grid appears.
3. Confirm posters render (TMDB images load — validates `remotePatterns`).
4. Click "Add" on a result. Button shows "Adding…", then "In library" once done.
5. Re-run the same search (or reload `/search` and search again) — the same show now shows "In library" immediately (validates the Route Handler's cross-reference against Supabase).
6. In the Supabase Studio (`supabase status` for the Studio URL) or via `psql`, confirm the `shows` row and its `episodes` rows exist for the added show, including a season 0 row if the show has specials.
7. Search for something with no results (e.g. "zzzqqqxx") — grid is empty, no error shown.

- [ ] **Step 7: Commit**

```bash
git add src/app/search/search-form.tsx src/app/search/page.tsx src/app/page.tsx
git commit -m "feat: add /search page with debounced search and add-to-library"
```

---

## Self-Review Notes

- **Spec coverage:** Typed TMDB client (search, show details, season details) ✅ Task 1. Search endpoint + debounced search page ✅ Tasks 3 & 5. Add-to-library flow (fetch show → fetch each season → snapshot atomically) ✅ Task 4, backed by Phase 2's `addShow`. Images built from TMDB paths + allowlisted domain ✅ Task 1 Step 9, Task 5. "Already in library" indicator ✅ Task 3 (`inLibrary`) + Task 5 (disabled button). Search debounced ✅ Task 5 (`DEBOUNCE_MS`). TMDB touched only for search/add (no refresh in this phase) ✅. Never a half-added show on TMDB failure ✅ — `addShow` only runs after all TMDB calls succeed.
- **Placeholder scan:** none — every step has runnable code.
- **Type consistency:** `TmdbShowDetails.seasons` (Task 1) → consumed by `buildNewShowInput` (Task 2) and the Server Action's `Promise.all` (Task 4) using the same `seasonNumber`/`episodeCount` fields throughout. `SearchResultItem` (Task 3) fields match exactly what `search-form.tsx` (Task 5) destructures (`tmdbId`, `name`, `overview`, `posterPath`, `firstAirDate`, `inLibrary`). `addShowToLibrary(tmdbId: number)` signature (Task 4) matches the call site in `search-form.tsx`'s `handleAdd` (Task 5).
