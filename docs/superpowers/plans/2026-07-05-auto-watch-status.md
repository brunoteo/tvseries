# Auto Watch Status Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Auto-transition `shows.watch_status` (plan_to_watch/watching/completed) from episode watch activity and TMDB status, per `docs/superpowers/specs/2026-07-05-auto-watch-status-design.md`.

**Architecture:** Two pure decision functions (`reconcileAfterWatchChange`, `reconcileAfterRefresh`) in a new `src/lib/library/reconcile-watch-status.ts` module, plus DB-touching orchestration wrappers in the same file. The existing mutation functions (`toggleEpisodeWatched`, `markSeasonWatched`, `refreshShow`) call the matching wrapper at the end of their own logic, so `watch_status` updates happen automatically no matter which caller triggers the mutation.

**Tech Stack:** TypeScript, Supabase (Postgres + supabase-js), Vitest, existing `createTestUserClient` test-schema harness (`src/lib/library/test-helpers.ts`).

## Global Constraints

- `dropped` is never touched automatically, under any rule (spec: "Rules").
- TMDB status `Ended` and `Canceled` both count as terminal; `Returning Series` does not (spec: "Rules").
- `allWatched` requires `progress.total > 0` — a show with 0 episodes is never "all watched" (spec: "Testing").
- No schema/migration changes — `watch_status` enum and `shows.status` column already exist (spec: "Architecture").
- No notification/badge UI, no scheduled polling — refresh stays manual-button-only (spec: "Out of scope").
- `toggleEpisodeWatched`'s public signature (`supabase, episodeId, watched`) must not change — callers in `actions.ts` stay untouched (spec: "Architecture").

---

### Task 1: Pure reconcile decision functions

**Files:**
- Create: `src/lib/library/reconcile-watch-status.ts`
- Test: `src/lib/library/reconcile-watch-status.test.ts`

**Interfaces:**
- Consumes: `Progress` type from `src/lib/library/progress.ts` (`{ watched: number; total: number }`), `WatchStatus` type from `src/lib/library/types.ts` (`'watching' | 'plan_to_watch' | 'completed' | 'dropped'`).
- Produces: `reconcileAfterWatchChange(current: WatchStatus, tmdbStatus: string | null, progress: Progress): WatchStatus | null` and `reconcileAfterRefresh(current: WatchStatus, tmdbStatus: string | null, progress: Progress): WatchStatus | null`. `null` means "no change". Both exported for Task 2 to build wrappers around and for direct unit testing.

- [ ] **Step 1: Write the failing tests**

```typescript
// src/lib/library/reconcile-watch-status.test.ts
import { describe, it, expect } from 'vitest'
import {
  reconcileAfterWatchChange,
  reconcileAfterRefresh,
} from './reconcile-watch-status'

describe('reconcileAfterWatchChange', () => {
  it('never changes a dropped show', () => {
    expect(
      reconcileAfterWatchChange('dropped', 'Ended', { watched: 3, total: 3 }),
    ).toBeNull()
    expect(
      reconcileAfterWatchChange('dropped', 'Returning Series', {
        watched: 0,
        total: 3,
      }),
    ).toBeNull()
  })

  it('moves plan_to_watch to watching once an episode is watched', () => {
    expect(
      reconcileAfterWatchChange('plan_to_watch', 'Returning Series', {
        watched: 1,
        total: 10,
      }),
    ).toBe('watching')
  })

  it('leaves plan_to_watch alone when nothing is watched yet', () => {
    expect(
      reconcileAfterWatchChange('plan_to_watch', 'Returning Series', {
        watched: 0,
        total: 10,
      }),
    ).toBeNull()
  })

  it('leaves watching alone while not all episodes are watched', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Returning Series', {
        watched: 4,
        total: 10,
      }),
    ).toBeNull()
  })

  it('moves to completed when all watched and status is Ended', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Ended', { watched: 10, total: 10 }),
    ).toBe('completed')
  })

  it('moves to completed when all watched and status is Canceled', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Canceled', {
        watched: 10,
        total: 10,
      }),
    ).toBe('completed')
  })

  it('does not move to completed when all watched but status is Returning Series', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Returning Series', {
        watched: 10,
        total: 10,
      }),
    ).toBeNull()
  })

  it('never treats a 0-total show as all-watched', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Ended', { watched: 0, total: 0 }),
    ).toBeNull()
  })

  it('reverts completed to watching when progress drops below 100%', () => {
    expect(
      reconcileAfterWatchChange('completed', 'Ended', { watched: 9, total: 10 }),
    ).toBe('watching')
  })

  it('leaves completed alone when it is still all-watched', () => {
    expect(
      reconcileAfterWatchChange('completed', 'Ended', {
        watched: 10,
        total: 10,
      }),
    ).toBeNull()
  })
})

describe('reconcileAfterRefresh', () => {
  it('never changes a dropped show', () => {
    expect(
      reconcileAfterRefresh('dropped', 'Returning Series', {
        watched: 5,
        total: 10,
      }),
    ).toBeNull()
  })

  it('moves completed to plan_to_watch when new unwatched episodes appear', () => {
    expect(
      reconcileAfterRefresh('completed', 'Returning Series', {
        watched: 10,
        total: 12,
      }),
    ).toBe('plan_to_watch')
  })

  it('moves to completed when all watched and status is now terminal', () => {
    expect(
      reconcileAfterRefresh('watching', 'Ended', { watched: 10, total: 10 }),
    ).toBe('completed')
  })

  it('leaves watching and plan_to_watch alone otherwise', () => {
    expect(
      reconcileAfterRefresh('watching', 'Returning Series', {
        watched: 4,
        total: 10,
      }),
    ).toBeNull()
    expect(
      reconcileAfterRefresh('plan_to_watch', 'Returning Series', {
        watched: 0,
        total: 10,
      }),
    ).toBeNull()
  })

  it('leaves completed alone when still all-watched', () => {
    expect(
      reconcileAfterRefresh('completed', 'Ended', { watched: 10, total: 10 }),
    ).toBeNull()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/library/reconcile-watch-status.test.ts`
Expected: FAIL — `Cannot find module './reconcile-watch-status'`

- [ ] **Step 3: Write minimal implementation**

```typescript
// src/lib/library/reconcile-watch-status.ts
import type { Progress } from './progress'
import type { WatchStatus } from './types'

const TERMINAL_TMDB_STATUSES = new Set(['Ended', 'Canceled'])

function isTerminal(tmdbStatus: string | null): boolean {
  return tmdbStatus !== null && TERMINAL_TMDB_STATUSES.has(tmdbStatus)
}

function isAllWatched(progress: Progress): boolean {
  return progress.total > 0 && progress.watched === progress.total
}

export function reconcileAfterWatchChange(
  current: WatchStatus,
  tmdbStatus: string | null,
  progress: Progress,
): WatchStatus | null {
  if (current === 'dropped') return null

  if (isAllWatched(progress) && isTerminal(tmdbStatus)) {
    return current === 'completed' ? null : 'completed'
  }
  if (current === 'completed') return 'watching'
  if (current === 'plan_to_watch' && progress.watched > 0) return 'watching'
  return null
}

export function reconcileAfterRefresh(
  current: WatchStatus,
  tmdbStatus: string | null,
  progress: Progress,
): WatchStatus | null {
  if (current === 'dropped') return null

  if (isAllWatched(progress) && isTerminal(tmdbStatus)) {
    return current === 'completed' ? null : 'completed'
  }
  if (current === 'completed') return 'plan_to_watch'
  return null
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/library/reconcile-watch-status.test.ts`
Expected: PASS (15 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/reconcile-watch-status.ts src/lib/library/reconcile-watch-status.test.ts
git commit -m "feat: add pure watch-status reconciliation rules"
```

---

### Task 2: DB-touching orchestration wrappers

**Files:**
- Modify: `src/lib/library/reconcile-watch-status.ts` (add wrappers below the pure functions from Task 1)
- Modify: `src/lib/library/reconcile-watch-status.test.ts` (add integration tests below the unit tests from Task 1)

**Interfaces:**
- Consumes: `getProgress(supabase, showId): Promise<Progress>` (`src/lib/library/progress.ts`), `setWatchStatus(supabase, showId, status): Promise<void>` (`src/lib/library/watch-status.ts`), `addShow(supabase, input): Promise<Show>` and `toggleEpisodeWatched(supabase, episodeId, watched): Promise<void>` (existing, for tests), `createTestUserClient(): Promise<{ supabase, cleanup }>` (`src/lib/library/test-helpers.ts`).
- Produces: `reconcileWatchStatusAfterWatchChange(supabase: SupabaseClient<Database>, showId: string): Promise<void>` and `reconcileWatchStatusAfterRefresh(supabase: SupabaseClient<Database>, showId: string): Promise<void>`. Task 3 and Task 4 call these directly.

- [ ] **Step 1: Write the failing tests**

First, change the top-of-file import in `src/lib/library/reconcile-watch-status.test.ts` from:

```typescript
import { describe, it, expect } from 'vitest'
```

to:

```typescript
import { describe, it, expect, afterEach } from 'vitest'
```

Then append to the end of `src/lib/library/reconcile-watch-status.test.ts`:

```typescript
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { toggleEpisodeWatched } from './watched-episodes'
import {
  reconcileWatchStatusAfterWatchChange,
  reconcileWatchStatusAfterRefresh,
} from './reconcile-watch-status'
import type { NewShowInput } from './types'

const oneEpisodeEndedShow: NewShowInput = {
  tmdbId: 900,
  name: 'Wrapper Show',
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
  ],
}

describe('reconcileWatchStatusAfterWatchChange (wrapper)', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('flips watch_status to completed once the only episode is watched on an Ended show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, oneEpisodeEndedShow)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)

    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)
    await reconcileWatchStatusAfterWatchChange(testUser.supabase, show.id)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('completed')
  })

  it('does nothing when no rule applies', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...oneEpisodeEndedShow,
      tmdbId: 901,
    })

    await reconcileWatchStatusAfterWatchChange(testUser.supabase, show.id)

    const { data: unchanged } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(unchanged?.watch_status).toBe('plan_to_watch')
  })
})

describe('reconcileWatchStatusAfterRefresh (wrapper)', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('drops a completed show back to plan_to_watch when it is no longer all-watched', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...oneEpisodeEndedShow,
      tmdbId: 902,
    })
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)
    await reconcileWatchStatusAfterWatchChange(testUser.supabase, show.id)

    await testUser.supabase
      .from('episodes')
      .insert({
        show_id: show.id,
        tmdb_episode_id: 2,
        season_number: 1,
        episode_number: 2,
        name: 'S1E2',
        overview: null,
        air_date: '2020-01-08',
        still_path: null,
        runtime: 30,
      })

    await reconcileWatchStatusAfterRefresh(testUser.supabase, show.id)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('plan_to_watch')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/library/reconcile-watch-status.test.ts`
Expected: FAIL — `reconcileWatchStatusAfterWatchChange is not a function` (or similar export error)

- [ ] **Step 3: Write minimal implementation**

Replace the full contents of `src/lib/library/reconcile-watch-status.ts` (merges the Task 1 pure functions with the new wrappers below into one import block):

```typescript
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Progress } from './progress'
import { getProgress } from './progress'
import type { WatchStatus } from './types'
import { setWatchStatus } from './watch-status'

const TERMINAL_TMDB_STATUSES = new Set(['Ended', 'Canceled'])

function isTerminal(tmdbStatus: string | null): boolean {
  return tmdbStatus !== null && TERMINAL_TMDB_STATUSES.has(tmdbStatus)
}

function isAllWatched(progress: Progress): boolean {
  return progress.total > 0 && progress.watched === progress.total
}

export function reconcileAfterWatchChange(
  current: WatchStatus,
  tmdbStatus: string | null,
  progress: Progress,
): WatchStatus | null {
  if (current === 'dropped') return null

  if (isAllWatched(progress) && isTerminal(tmdbStatus)) {
    return current === 'completed' ? null : 'completed'
  }
  if (current === 'completed') return 'watching'
  if (current === 'plan_to_watch' && progress.watched > 0) return 'watching'
  return null
}

export function reconcileAfterRefresh(
  current: WatchStatus,
  tmdbStatus: string | null,
  progress: Progress,
): WatchStatus | null {
  if (current === 'dropped') return null

  if (isAllWatched(progress) && isTerminal(tmdbStatus)) {
    return current === 'completed' ? null : 'completed'
  }
  if (current === 'completed') return 'plan_to_watch'
  return null
}

async function loadShowState(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<{ watchStatus: WatchStatus; tmdbStatus: string | null }> {
  const { data, error } = await supabase
    .from('shows')
    .select('watch_status, status')
    .eq('id', showId)
    .single()

  if (error || !data) {
    throw new Error(`Failed to load show for reconciliation: ${error?.message}`)
  }

  return { watchStatus: data.watch_status, tmdbStatus: data.status }
}

export async function reconcileWatchStatusAfterWatchChange(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<void> {
  const { watchStatus, tmdbStatus } = await loadShowState(supabase, showId)
  const progress = await getProgress(supabase, showId)
  const next = reconcileAfterWatchChange(watchStatus, tmdbStatus, progress)
  if (next) {
    await setWatchStatus(supabase, showId, next)
  }
}

export async function reconcileWatchStatusAfterRefresh(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<void> {
  const { watchStatus, tmdbStatus } = await loadShowState(supabase, showId)
  const progress = await getProgress(supabase, showId)
  const next = reconcileAfterRefresh(watchStatus, tmdbStatus, progress)
  if (next) {
    await setWatchStatus(supabase, showId, next)
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/library/reconcile-watch-status.test.ts`
Expected: PASS (18 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/reconcile-watch-status.ts src/lib/library/reconcile-watch-status.test.ts
git commit -m "feat: add DB wrappers for watch-status reconciliation"
```

---

### Task 3: Wire reconciliation into episode/season watch toggles

**Files:**
- Modify: `src/lib/library/watched-episodes.ts`
- Test: `src/lib/library/watched-episodes.test.ts` (new file — none exists today)

**Interfaces:**
- Consumes: `reconcileWatchStatusAfterWatchChange(supabase, showId): Promise<void>` (Task 2).
- Produces: no signature changes to `toggleEpisodeWatched(supabase, episodeId, watched)` or `markSeasonWatched(supabase, showId, seasonNumber, watched)` — both now also reconcile `watch_status` as a side effect.

- [ ] **Step 1: Write the failing tests**

```typescript
// src/lib/library/watched-episodes.test.ts
import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { toggleEpisodeWatched, markSeasonWatched } from './watched-episodes'
import type { NewShowInput } from './types'

const twoEpisodeEndedShow: NewShowInput = {
  tmdbId: 950,
  name: 'Toggle Show',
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

describe('toggleEpisodeWatched (watch_status side effect)', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('moves plan_to_watch to watching on the first watched episode', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, twoEpisodeEndedShow)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
      .order('episode_number', { ascending: true })

    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('watching')
  })

  it('moves to completed once every episode is watched on an Ended show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...twoEpisodeEndedShow,
      tmdbId: 951,
    })
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
      .order('episode_number', { ascending: true })

    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)
    await toggleEpisodeWatched(testUser.supabase, episodes![1].id, true)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('completed')
  })

  it('reverts completed to watching when an episode is un-watched', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...twoEpisodeEndedShow,
      tmdbId: 952,
    })
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
      .order('episode_number', { ascending: true })

    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)
    await toggleEpisodeWatched(testUser.supabase, episodes![1].id, true)
    await toggleEpisodeWatched(testUser.supabase, episodes![1].id, false)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('watching')
  })

  it('never auto-touches a dropped show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...twoEpisodeEndedShow,
      tmdbId: 953,
    })
    await testUser.supabase
      .from('shows')
      .update({ watch_status: 'dropped' })
      .eq('id', show.id)

    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('dropped')
  })
})

describe('markSeasonWatched (watch_status side effect)', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('moves to completed when marking the whole (only) season watched on an Ended show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...twoEpisodeEndedShow,
      tmdbId: 954,
    })

    await markSeasonWatched(testUser.supabase, show.id, 1, true)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('completed')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/library/watched-episodes.test.ts`
Expected: FAIL — `watch_status` stays `plan_to_watch`/`completed` unexpectedly (assertions fail, no reconciliation wired up yet)

- [ ] **Step 3: Write minimal implementation**

Replace the full contents of `src/lib/library/watched-episodes.ts`:

```typescript
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { reconcileWatchStatusAfterWatchChange } from './reconcile-watch-status'

export async function toggleEpisodeWatched(
  supabase: SupabaseClient<Database>,
  episodeId: string,
  watched: boolean,
): Promise<void> {
  const { data: episode, error: episodeError } = await supabase
    .from('episodes')
    .select('show_id')
    .eq('id', episodeId)
    .single()

  if (episodeError || !episode) {
    throw new Error(`Failed to load episode: ${episodeError?.message}`)
  }

  if (watched) {
    const { error } = await supabase.from('watched_episodes').upsert(
      { episode_id: episodeId },
      { onConflict: 'user_id,episode_id', ignoreDuplicates: true },
    )
    if (error) {
      throw new Error(`Failed to mark episode watched: ${error.message}`)
    }
  } else {
    const { error } = await supabase
      .from('watched_episodes')
      .delete()
      .eq('episode_id', episodeId)

    if (error) {
      throw new Error(`Failed to mark episode unwatched: ${error.message}`)
    }
  }

  await reconcileWatchStatusAfterWatchChange(supabase, episode.show_id)
}

export async function markSeasonWatched(
  supabase: SupabaseClient<Database>,
  showId: string,
  seasonNumber: number,
  watched: boolean,
): Promise<void> {
  const { data: episodes, error: episodesError } = await supabase
    .from('episodes')
    .select('id')
    .eq('show_id', showId)
    .eq('season_number', seasonNumber)

  if (episodesError) {
    throw new Error(`Failed to load season episodes: ${episodesError.message}`)
  }

  const episodeIds = (episodes ?? []).map((episode) => episode.id)
  if (episodeIds.length === 0) return

  if (watched) {
    const { error } = await supabase.from('watched_episodes').upsert(
      episodeIds.map((episodeId) => ({ episode_id: episodeId })),
      { onConflict: 'user_id,episode_id', ignoreDuplicates: true },
    )
    if (error) {
      throw new Error(`Failed to mark season watched: ${error.message}`)
    }
  } else {
    const { error } = await supabase
      .from('watched_episodes')
      .delete()
      .in('episode_id', episodeIds)

    if (error) {
      throw new Error(`Failed to mark season unwatched: ${error.message}`)
    }
  }

  await reconcileWatchStatusAfterWatchChange(supabase, showId)
}

export async function getLastWatchedAt(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from('watched_episodes')
    .select('watched_at, episodes!inner(show_id)')
    .eq('episodes.show_id', showId)
    .order('watched_at', { ascending: false })
    .limit(1)

  if (error) {
    throw new Error(`Failed to load last watched time: ${error.message}`)
  }

  return data?.[0]?.watched_at ?? null
}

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

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/library/watched-episodes.test.ts`
Expected: PASS (5 tests)

Also re-run the full library suite to confirm no regressions from the `toggleEpisodeWatched`/`markSeasonWatched` changes:

Run: `npx vitest run src/lib/library`
Expected: PASS (all existing + new tests, including `progress.test.ts` and `refresh-show.test.ts` which call these functions)

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/watched-episodes.ts src/lib/library/watched-episodes.test.ts
git commit -m "feat: auto-reconcile watch_status on episode/season toggle"
```

---

### Task 4: Wire reconciliation into TMDB refresh

**Files:**
- Modify: `src/lib/library/refresh-show.ts`
- Modify: `src/lib/library/refresh-show.test.ts` (add one test to the existing `describe('refreshShow', ...)` block)

**Interfaces:**
- Consumes: `reconcileWatchStatusAfterRefresh(supabase, showId): Promise<void>` (Task 2).
- Produces: no signature change to `refreshShow(supabase, showId, input): Promise<Show>` — the returned `Show` now reflects any auto-updated `watch_status`.

- [ ] **Step 1: Write the failing test**

Add to `src/lib/library/refresh-show.test.ts`, inside the existing `describe('refreshShow', ...)` block (after the existing tests, before the closing `})`):

```typescript
  it('drops a completed show back to plan_to_watch when refresh reveals new unwatched episodes', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const added = await addShow(testUser.supabase, {
      ...originalShow,
      tmdbId: 602,
      status: 'Ended',
    })
    const { data: episodesBefore } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', added.id)
    await toggleEpisodeWatched(testUser.supabase, episodesBefore![0].id, true)

    const { data: completedShow } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', added.id)
      .single()
    expect(completedShow?.watch_status).toBe('completed')

    const refreshed = await refreshShow(testUser.supabase, added.id, {
      ...originalShow,
      tmdbId: 602,
      status: 'Returning Series',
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

    expect(refreshed.watch_status).toBe('plan_to_watch')
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/library/refresh-show.test.ts`
Expected: FAIL — `refreshed.watch_status` is `'completed'`, not `'plan_to_watch'`

- [ ] **Step 3: Write minimal implementation**

In `src/lib/library/refresh-show.ts`, add the import and call the wrapper before the final fetch:

```typescript
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { reconcileWatchStatusAfterRefresh } from './reconcile-watch-status'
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

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/library/refresh-show.test.ts`
Expected: PASS (4 tests)

Then run the full suite to confirm no regressions project-wide:

Run: `npx vitest run`
Expected: PASS (all tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/refresh-show.ts src/lib/library/refresh-show.test.ts
git commit -m "feat: auto-reconcile watch_status on TMDB refresh"
```
