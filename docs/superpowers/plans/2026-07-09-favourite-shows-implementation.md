# Favourite Shows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a user mark a show as a favourite from the library card or show detail page, and filter the library grid down to favourites via a fifth filter pill.

**Architecture:** One boolean column (`shows.is_favourite`) drives everything. A single `setFavourite` library function is called from two thin server actions (one per route, following the existing `actions.ts` convention). `listShows`'s existing single-value filter param is widened to accept `'favourite'` as a fifth option alongside the four `WatchStatus` values, since a favourite-only filter and a status filter are mutually exclusive in the UI. Two new client components (`FavouriteButton`, `FavouriteCardButton`) mirror the existing `RefreshButton`/`RemoveCardButton` patterns exactly — same `useTransition`, same icon-button shape, same optimistic local state as `StatusSelect`.

**Tech Stack:** Next.js (App Router, Server Actions), Supabase (Postgres + RLS), vitest (integration tests against local Supabase), TypeScript.

## Global Constraints

- No RLS policy changes — `is_favourite` is covered by the existing `shows_all_own` `for all` policy.
- No new page, no dashboard section, no combined status+favourite filter — confirmed out of scope in the spec.
- Match existing code style exactly: no comments explaining what code does, no error handling beyond letting Supabase errors throw (consistent with every other action/lib function in this codebase).
- `pnpm db:start` must be running locally before any test task (`.env.test.local` must be populated) — same requirement as every existing `lib/library/*.test.ts`.

---

## File Structure

- **Create** `supabase/migrations/20260709000000_add_favourite_to_shows.sql` — schema change.
- **Regenerate** `src/lib/supabase/database.types.ts` — via `pnpm db:types`, not hand-edited.
- **Create** `src/lib/library/favourite.ts` — `setFavourite()`, the single write path for the new column.
- **Create** `src/lib/library/favourite.test.ts` — integration tests for `setFavourite`.
- **Modify** `src/lib/library/list-shows.ts` — widen filter param to accept `'favourite'`.
- **Modify** `src/lib/library/list-shows.test.ts` — add a favourite-filter test case.
- **Modify** `src/app/show/[tmdbId]/actions.ts` — add `toggleFavourite` server action.
- **Modify** `src/app/library/actions.ts` — add `toggleFavouriteFromLibrary` server action.
- **Create** `src/app/show/[tmdbId]/favourite-button.tsx` — detail-page toggle.
- **Modify** `src/app/show/[tmdbId]/page.tsx` — render `FavouriteButton` in the button row.
- **Create** `src/app/library/favourite-card-button.tsx` — grid-card toggle.
- **Modify** `src/app/library/page.tsx` — render the card button, add the fifth filter pill, widen filter typing.

---

### Task 1: Migration + regenerated types

**Files:**
- Create: `supabase/migrations/20260709000000_add_favourite_to_shows.sql`
- Modify (regenerated, not hand-edited): `src/lib/supabase/database.types.ts`

**Interfaces:**
- Produces: `public.shows.is_favourite boolean not null default false`, which after regeneration appears as `is_favourite: boolean` on `Database['public']['Tables']['shows']['Row']` (and therefore on the `Show` type in `src/lib/library/types.ts`, which is a type alias — no manual edit needed there).

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/20260709000000_add_favourite_to_shows.sql
alter table public.shows
  add column is_favourite boolean not null default false;
```

- [ ] **Step 2: Apply it to the local stack**

Run: `pnpm db:reset`
Expected: migration runs with no errors; output ends with the seed/reset summary Supabase CLI normally prints.

- [ ] **Step 3: Regenerate types**

Run: `pnpm db:types`
Expected: `src/lib/supabase/database.types.ts` is rewritten; `git diff src/lib/supabase/database.types.ts` shows a new `is_favourite: boolean` field under `shows: { Row: { ... } }` (and matching `Insert`/`Update` variants).

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260709000000_add_favourite_to_shows.sql src/lib/supabase/database.types.ts
git commit -m "feat: add is_favourite column to shows"
```

---

### Task 2: `setFavourite` library function

**Files:**
- Create: `src/lib/library/favourite.ts`
- Test: `src/lib/library/favourite.test.ts`

**Interfaces:**
- Consumes: `SupabaseClient<Database>` (from `@supabase/supabase-js` / `@/lib/supabase/database.types`), `createTestUserClient()` and `addShow()` (both already exist, from `./test-helpers` and `./add-show`), `NewShowInput` (from `./types`).
- Produces: `setFavourite(supabase: SupabaseClient<Database>, showId: string, isFavourite: boolean): Promise<void>` — later tasks (server actions) call this directly.

- [ ] **Step 1: Write the failing tests**

```ts
// src/lib/library/favourite.test.ts
import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { setFavourite } from './favourite'
import type { NewShowInput } from './types'

const minimalShow: NewShowInput = {
  tmdbId: 800,
  name: 'Favourite Test Show',
  overview: null,
  posterPath: null,
  backdropPath: null,
  status: 'Returning Series',
  firstAirDate: '2020-01-01',
  genres: [],
  episodes: [],
}

describe('setFavourite', () => {
  let cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    await Promise.all(cleanups.map((cleanup) => cleanup()))
    cleanups = []
  })

  it('defaults to false and can be toggled on and off', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, minimalShow)
    expect(show.is_favourite).toBe(false)

    await setFavourite(testUser.supabase, show.id, true)
    const { data: favourited } = await testUser.supabase
      .from('shows')
      .select('is_favourite')
      .eq('id', show.id)
      .single()
    expect(favourited?.is_favourite).toBe(true)

    await setFavourite(testUser.supabase, show.id, false)
    const { data: unfavourited } = await testUser.supabase
      .from('shows')
      .select('is_favourite')
      .eq('id', show.id)
      .single()
    expect(unfavourited?.is_favourite).toBe(false)
  })

  it('affects no rows for a show owned by another user', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanups.push(ownerA.cleanup, ownerB.cleanup)

    const show = await addShow(ownerA.supabase, { ...minimalShow, tmdbId: 801 })

    await setFavourite(ownerB.supabase, show.id, true)

    const { data: stillOriginal } = await ownerA.supabase
      .from('shows')
      .select('is_favourite')
      .eq('id', show.id)
      .single()

    expect(stillOriginal?.is_favourite).toBe(false)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test src/lib/library/favourite.test.ts`
Expected: FAIL — `Cannot find module './favourite'` (module doesn't exist yet).

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/library/favourite.ts
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

export async function setFavourite(
  supabase: SupabaseClient<Database>,
  showId: string,
  isFavourite: boolean,
): Promise<void> {
  const { error } = await supabase
    .from('shows')
    .update({ is_favourite: isFavourite })
    .eq('id', showId)

  if (error) {
    throw new Error(`Failed to set favourite: ${error.message}`)
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test src/lib/library/favourite.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/favourite.ts src/lib/library/favourite.test.ts
git commit -m "feat: add setFavourite library function"
```

---

### Task 3: `listShows` favourite filter

**Files:**
- Modify: `src/lib/library/list-shows.ts`
- Test: `src/lib/library/list-shows.test.ts`

**Interfaces:**
- Consumes: `setFavourite` (Task 2, `src/lib/library/favourite.ts`), existing `addShow`, `setWatchStatus`, `createTestUserClient`.
- Produces: `LibraryFilter` type (`WatchStatus | 'favourite'`), exported from `src/lib/library/list-shows.ts`; `listShows(supabase, filter?: LibraryFilter)`. Task 6 (library page) imports `LibraryFilter` from here.

- [ ] **Step 1: Write the failing test**

Add to `src/lib/library/list-shows.test.ts`, inside the existing `describe('listShows', ...)` block, after the `'filters by watch_status when provided'` test:

```ts
  it('filters by favourite when provided', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const favourite = await addShow(testUser.supabase, {
      ...sampleShow,
      tmdbId: 704,
    })
    const notFavourite = await addShow(testUser.supabase, {
      ...sampleShow,
      tmdbId: 705,
    })
    await setFavourite(testUser.supabase, favourite.id, true)

    const result = await listShows(testUser.supabase, 'favourite')

    expect(result).toHaveLength(1)
    expect(result[0].show.id).toBe(favourite.id)
    expect(result.some((item) => item.show.id === notFavourite.id)).toBe(false)
  })
```

Add the import at the top of the file:

```ts
import { setFavourite } from './favourite'
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test src/lib/library/list-shows.test.ts`
Expected: FAIL — result has length 2, not 1 (current `listShows` ignores the `'favourite'` value entirely: `.eq('watch_status', 'favourite')` matches nothing, so today it would actually return 0 not 1 — either way, not the expected pass).

- [ ] **Step 3: Update `listShows`**

```ts
// src/lib/library/list-shows.ts
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Progress } from './progress'
import type { Show, WatchStatus } from './types'

export type LibraryFilter = WatchStatus | 'favourite'

export interface ShowWithProgress {
  show: Show
  progress: Progress
}

export async function listShows(
  supabase: SupabaseClient<Database>,
  filter?: LibraryFilter,
): Promise<ShowWithProgress[]> {
  let query = supabase
    .from('shows')
    .select('*')
    .order('added_at', { ascending: false })

  if (filter === 'favourite') {
    query = query.eq('is_favourite', true)
  } else if (filter) {
    query = query.eq('watch_status', filter)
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

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test src/lib/library/list-shows.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/library/list-shows.ts src/lib/library/list-shows.test.ts
git commit -m "feat: add favourite filter to listShows"
```

---

### Task 4: Server actions

**Files:**
- Modify: `src/app/show/[tmdbId]/actions.ts`
- Modify: `src/app/library/actions.ts`

**Interfaces:**
- Consumes: `setFavourite` (Task 2, `@/lib/library/favourite`).
- Produces: `toggleFavourite(showId: string, tmdbId: number, isFavourite: boolean): Promise<void>` (from `show/[tmdbId]/actions.ts`) and `toggleFavouriteFromLibrary(showId: string, isFavourite: boolean): Promise<void>` (from `library/actions.ts`). Tasks 5 and 6 import these respectively.

No dedicated test file — server actions are untested elsewhere in this codebase (e.g. `removeShowFromLibrary`, `updateWatchStatus` have no action-level tests; only the underlying `lib/library` functions are tested). This task is verified via the manual UI check at the end of Tasks 5 and 6.

- [ ] **Step 1: Add the action to the show detail route**

In `src/app/show/[tmdbId]/actions.ts`, add the import and function:

```ts
import { setFavourite } from '@/lib/library/favourite'
```

```ts
export async function toggleFavourite(
  showId: string,
  tmdbId: number,
  isFavourite: boolean,
): Promise<void> {
  const supabase = await createClient()
  await setFavourite(supabase, showId, isFavourite)
  revalidatePath(`/show/${tmdbId}`)
}
```

- [ ] **Step 2: Add the action to the library route**

In `src/app/library/actions.ts`, add the import and function:

```ts
import { setFavourite } from '@/lib/library/favourite'
```

```ts
export async function toggleFavouriteFromLibrary(
  showId: string,
  isFavourite: boolean,
): Promise<void> {
  const supabase = await createClient()
  await setFavourite(supabase, showId, isFavourite)
  revalidatePath('/library')
}
```

- [ ] **Step 3: Typecheck**

Run: `pnpm lint`
Expected: no new errors from these two files.

- [ ] **Step 4: Commit**

```bash
git add src/app/show/\[tmdbId\]/actions.ts src/app/library/actions.ts
git commit -m "feat: add toggleFavourite server actions"
```

---

### Task 5: Show detail page toggle button

**Files:**
- Create: `src/app/show/[tmdbId]/favourite-button.tsx`
- Modify: `src/app/show/[tmdbId]/page.tsx`

**Interfaces:**
- Consumes: `toggleFavourite` (Task 4, `./actions`), `show.id: string`, `show.tmdb_id: number`, `show.is_favourite: boolean` (all already present on the `Show` type after Task 1).
- Produces: `<FavouriteButton showId tmdbId initialIsFavourite />` React component.

- [ ] **Step 1: Write the component**

```tsx
// src/app/show/[tmdbId]/favourite-button.tsx
'use client'

import { useState, useTransition } from 'react'
import { toggleFavourite } from './actions'

export function FavouriteButton({
  showId,
  tmdbId,
  initialIsFavourite,
}: {
  showId: string
  tmdbId: number
  initialIsFavourite: boolean
}) {
  const [isFavourite, setIsFavourite] = useState(initialIsFavourite)
  const [isPending, startTransition] = useTransition()

  function handleClick() {
    const next = !isFavourite
    setIsFavourite(next)
    startTransition(async () => {
      await toggleFavourite(showId, tmdbId, next)
    })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      aria-label={isFavourite ? 'Remove from favourites' : 'Add to favourites'}
      className={`flex w-[50px] items-center justify-center rounded-[13px] border transition active:scale-[0.96] disabled:opacity-50 ${
        isFavourite
          ? 'border-[rgba(231,183,104,.35)] bg-[rgba(231,183,104,.14)] hover:bg-[rgba(231,183,104,.2)]'
          : 'border-border bg-surface-strong hover:bg-white/[0.03]'
      }`}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill={isFavourite ? '#e7b768' : 'none'}
        stroke={isFavourite ? '#e7b768' : '#c9c3b8'}
        strokeWidth="1.8"
      >
        <path d="M12 2.5l2.9 6.4 6.9.7-5.2 4.7 1.5 6.9-6.1-3.6-6.1 3.6 1.5-6.9-5.2-4.7 6.9-.7z" />
      </svg>
    </button>
  )
}
```

- [ ] **Step 2: Wire it into the show detail page**

In `src/app/show/[tmdbId]/page.tsx`, add the import:

```ts
import { FavouriteButton } from './favourite-button'
```

Update the button row (currently `StatusSelect` / `RefreshButton` / `RemoveButton`):

```tsx
        <div className="flex gap-2.5">
          <StatusSelect showId={show.id} tmdbId={tmdbIdNumber} initialStatus={show.watch_status} />
          <FavouriteButton
            showId={show.id}
            tmdbId={tmdbIdNumber}
            initialIsFavourite={show.is_favourite}
          />
          <RefreshButton showId={show.id} tmdbId={tmdbIdNumber} />
          <RemoveButton showId={show.id} name={show.name} />
        </div>
```

- [ ] **Step 3: Manual check**

Run: `pnpm dev`, open any show detail page (`/show/<tmdbId>` for a show already in the library). Click the new star button: it should fill gold immediately, stay gold after a page refresh, and toggle back to outline on a second click.

- [ ] **Step 4: Commit**

```bash
git add src/app/show/\[tmdbId\]/favourite-button.tsx src/app/show/\[tmdbId\]/page.tsx
git commit -m "feat: add favourite toggle to show detail page"
```

---

### Task 6: Library grid — card button + fifth filter pill

**Files:**
- Create: `src/app/library/favourite-card-button.tsx`
- Modify: `src/app/library/page.tsx`

**Interfaces:**
- Consumes: `toggleFavouriteFromLibrary` (Task 4, `./actions`), `LibraryFilter` (Task 3, `@/lib/library/list-shows`), `listShows` (Task 3, widened signature).
- Produces: `<FavouriteCardButton showId isFavourite />` React component; updated `LibraryPage` with a 5th filter pill and a favourite toggle rendered on every card.

- [ ] **Step 1: Write the card button component**

```tsx
// src/app/library/favourite-card-button.tsx
'use client'

import { useState, useTransition } from 'react'
import { toggleFavouriteFromLibrary } from './actions'

export function FavouriteCardButton({
  showId,
  isFavourite: initialIsFavourite,
}: {
  showId: string
  isFavourite: boolean
}) {
  const [isFavourite, setIsFavourite] = useState(initialIsFavourite)
  const [isPending, startTransition] = useTransition()

  function handleClick(event: React.MouseEvent) {
    event.preventDefault()
    event.stopPropagation()

    const next = !isFavourite
    setIsFavourite(next)
    startTransition(async () => {
      await toggleFavouriteFromLibrary(showId, next)
    })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      aria-label={isFavourite ? 'Remove from favourites' : 'Add to favourites'}
      className="absolute right-2.5 bottom-2.5 flex h-6 w-6 items-center justify-center rounded-full backdrop-blur-sm transition active:scale-[0.9] disabled:opacity-50"
      style={{ background: 'rgba(25,22,16,.7)' }}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill={isFavourite ? '#e7b768' : 'none'}
        stroke={isFavourite ? '#e7b768' : '#c9c3b8'}
        strokeWidth="2.2"
      >
        <path d="M12 2.5l2.9 6.4 6.9.7-5.2 4.7 1.5 6.9-6.1-3.6-6.1 3.6 1.5-6.9-5.2-4.7 6.9-.7z" />
      </svg>
    </button>
  )
}
```

- [ ] **Step 2: Update the library page**

Replace the contents of `src/app/library/page.tsx`:

```tsx
import Image from 'next/image'
import Link from 'next/link'
import { listShows, type LibraryFilter } from '@/lib/library/list-shows'
import type { WatchStatus } from '@/lib/library/types'
import { createClient } from '@/lib/supabase/server'
import { tmdbImageUrl } from '@/lib/tmdb/image'
import { FavouriteCardButton } from './favourite-card-button'
import { RemoveCardButton } from './remove-card-button'

const FILTERS: { value: LibraryFilter | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan' },
  { value: 'completed', label: 'Completed' },
  { value: 'dropped', label: 'Dropped' },
  { value: 'favourite', label: 'Favourites' },
]

const WATCH_STATUSES: WatchStatus[] = [
  'watching',
  'plan_to_watch',
  'completed',
  'dropped',
]

const STATUS_LABEL: Record<WatchStatus, string> = Object.fromEntries(
  FILTERS.filter((filter): filter is { value: WatchStatus; label: string } =>
    (WATCH_STATUSES as string[]).includes(filter.value),
  ).map((filter) => [filter.value, filter.label]),
) as Record<WatchStatus, string>

function isLibraryFilter(value: string): value is LibraryFilter {
  return (WATCH_STATUSES as string[]).includes(value) || value === 'favourite'
}

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  const { status } = await searchParams
  const activeFilter = status && isLibraryFilter(status) ? status : 'all'

  const supabase = await createClient()
  const shows = await listShows(
    supabase,
    activeFilter === 'all' ? undefined : activeFilter,
  )

  return (
    <main className="flex flex-col gap-5 px-6 pt-4">
      <div>
        <h1 className="font-serif text-[32px] text-primary">Library</h1>
        <p className="mt-0.5 text-[13px] text-muted">{shows.length} shows</p>
      </div>

      <div className="-mx-6 flex gap-2.5 overflow-x-auto px-6">
        {FILTERS.map((filter) => (
          <Link
            key={filter.value}
            href={filter.value === 'all' ? '/library' : `/library?status=${filter.value}`}
            className={`shrink-0 rounded-full px-4 py-2 text-sm whitespace-nowrap transition active:scale-[0.96] ${
              activeFilter === filter.value
                ? 'bg-gold font-semibold text-ink'
                : 'border border-border bg-surface-strong text-secondary'
            }`}
          >
            {filter.label}
          </Link>
        ))}
      </div>

      {shows.length === 0 ? (
        <p className="text-sm text-body">No shows here yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4">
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
                className="block transition-transform duration-200 hover:scale-[1.015] active:scale-[0.98]"
              >
                <div className="poster-fallback relative aspect-[2/3] overflow-hidden rounded-2xl">
                  {posterUrl ? (
                    <Image
                      src={posterUrl}
                      alt={show.name}
                      fill
                      sizes="(max-width: 480px) 50vw, 224px"
                      className="object-cover"
                    />
                  ) : null}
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
                </div>
                <p className="mt-2 font-serif text-base text-primary">{show.name}</p>
                <p className="text-[11px] text-muted">
                  {progress.watched} / {progress.total} · {STATUS_LABEL[show.watch_status]}
                </p>
              </Link>
            )
          })}
        </div>
      )}
    </main>
  )
}
```

- [ ] **Step 3: Typecheck and lint**

Run: `pnpm lint`
Expected: no errors.

- [ ] **Step 4: Manual check**

Run: `pnpm dev`, open `/library`. Confirm:
- A 6th... i.e. a "Favourites" pill appears after "Dropped".
- Clicking a card's star (bottom-right of the poster) toggles it without navigating to the show page.
- Clicking "Favourites" shows only starred shows, regardless of their watch status.
- Clicking any other pill still behaves exactly as before.

- [ ] **Step 5: Commit**

```bash
git add src/app/library/favourite-card-button.tsx src/app/library/page.tsx
git commit -m "feat: add favourite toggle and filter to library grid"
```

---

### Task 7: Full test suite + lint pass

**Files:** none (verification only)

- [ ] **Step 1: Run the full test suite**

Run: `pnpm test`
Expected: all tests pass, including the new `favourite.test.ts` and the updated `list-shows.test.ts`.

- [ ] **Step 2: Run lint across the whole project**

Run: `pnpm lint`
Expected: no errors.

- [ ] **Step 3: Run a production build**

Run: `pnpm build`
Expected: build succeeds with no type errors (this catches any drift between the regenerated `database.types.ts` and code written before Task 1's regeneration landed).

No commit for this task — it's a verification checkpoint, not a code change.

---

## Self-Review Notes

- **Spec coverage:** migration (Task 1) → `setFavourite` (Task 2) → `listShows` filter (Task 3) → server actions (Task 4) → show detail UI (Task 5) → library grid UI + filter pill (Task 6) → full verification (Task 7). Every section of `docs/superpowers/specs/2026-07-09-favourite-shows-design.md` has a corresponding task.
- **Type consistency checked:** `setFavourite(supabase, showId, isFavourite)` signature is identical across Task 2's definition, Task 4's two call sites, and Task 5/6's components. `LibraryFilter` is defined once in Task 3 and consumed as-is in Task 6 (no renamed alias). `show.is_favourite` is read the same way in Task 5 (`show.is_favourite`) and Task 6 (`show.is_favourite`) — both come from the same `Show` type.
- **No placeholders:** every step has complete, runnable code or an exact command with an expected result.
