# Favourite Shows Design

## Problem

No way to mark a show as a favourite. Every show in the library looks the
same regardless of how much the user cares about it, and there is no way to
quickly filter down to "the shows I love" separate from watch progress.

## Goal

Let a user toggle a show as favourite, from either the library card or the
show detail page. Add a fifth filter pill to the library grid ("Favourites")
that shows only favourited shows, mutually exclusive with the existing
status pills (All / Watching / Plan / Completed / Dropped), following the
exact same pattern those pills already use.

## Data layer

New migration, `add_favourite_to_shows`:

```sql
alter table public.shows
  add column is_favourite boolean not null default false;
```

No RLS changes needed — the existing `shows_all_own` policy already covers
`update` on this column (`for all using (user_id = auth.uid())`).

`Show` type (`src/lib/library/types.ts`) picks up `is_favourite` automatically
via the generated `Database['public']['Tables']['shows']['Row']` type once
`database.types.ts` is regenerated from the new schema.

New `src/lib/library/favourite.ts`, mirroring `watch-status.ts`:

```ts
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

## Filtering

The library page's filter model currently treats `status` as a `WatchStatus`
value matched against `watch_status`. Favourites needs to be a fifth,
mutually-exclusive option in the same `?status=` param, but it filters a
different column. `listShows` (`src/lib/library/list-shows.ts`) changes its
filter parameter from a bare `WatchStatus` to a discriminated filter value:

```ts
export type LibraryFilter = WatchStatus | 'favourite'

export async function listShows(
  supabase: SupabaseClient<Database>,
  filter?: LibraryFilter,
): Promise<ShowWithProgress[]> {
  let query = supabase.from('shows').select('*').order('added_at', { ascending: false })

  if (filter === 'favourite') {
    query = query.eq('is_favourite', true)
  } else if (filter) {
    query = query.eq('watch_status', filter)
  }
  // ...
}
```

`src/app/library/page.tsx`:

- `FILTERS` array gains `{ value: 'favourite', label: 'Favourites' }` at the
  end.
- `isWatchStatus` type guard is replaced by a broader `isLibraryFilter` guard
  that also accepts `'favourite'`.
- `activeFilter` type becomes `LibraryFilter | 'all'`.
- `STATUS_LABEL` lookup (used for the small status line under each poster)
  is unaffected — it only ever looks up a show's actual `watch_status`, never
  the active filter.

## Server actions

`src/app/show/[tmdbId]/actions.ts` (add):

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

`src/app/library/actions.ts` (add, same pattern as `removeShowFromLibrary`
there — no redirect, page revalidates in place):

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

## UI

**Library card** (`src/app/library/favourite-card-button.tsx`, new client
component, sibling to `remove-card-button.tsx`): small circular icon button
absolutely positioned **bottom-right** of the poster. Top-left already holds
the progress-percent badge, top-right holds `RemoveCardButton`; bottom-right
is open (the bottom edge only has the 1px progress-bar strip). Star icon,
filled gold when `is_favourite`, outline gray otherwise. Same
`preventDefault`/`stopPropagation` requirement as `RemoveCardButton` since the
card is wrapped in a `Link`. Optimistic local state + `useTransition`,
matching `StatusSelect`'s pattern (flip icon immediately, call the action in
a transition, no rollback on error — consistent with the rest of the app,
which has no error-toast/rollback anywhere).

**Show detail page** (`src/app/show/[tmdbId]/favourite-button.tsx`, new
client component): icon button placed in the existing button row next to
`StatusSelect`:

```tsx
<div className="flex gap-2.5">
  <StatusSelect .../>
  <FavouriteButton showId={show.id} tmdbId={show.tmdb_id} initialIsFavourite={show.is_favourite} />
  <RefreshButton .../>
  <RemoveButton .../>
</div>
```

Visually: same 50px icon-button shape as `RefreshButton`/`RemoveButton`, gold
border/fill when active (matches the gold accent `StatusSelect` already
uses), neutral/outline when not. Star SVG, filled vs. outline swapped by
state.

## Testing

New `src/lib/library/favourite.test.ts`, mirroring `watch-status.test.ts`
exactly (real Supabase test instance via `createTestUserClient`, no mocking):

- Happy path: add a show, `is_favourite` defaults to `false`; call
  `setFavourite(..., true)`, assert it flips; call again with `false`, assert
  it flips back.
- RLS ownership: show owned by user A, user B calls `setFavourite` on it,
  assert the show's `is_favourite` is unchanged for user A.

`listShows` filter behavior gets a new case added to the existing
`src/lib/library/list-shows.test.ts`: add a favourited and a
non-favourited show, filter by `'favourite'`, assert only the favourited
one comes back.

No new component/e2e tests, matching the project's current coverage level.

## Out of scope

- No dashboard "Favourites" section.
- No combined filter (e.g. Watching + Favourite simultaneously) — confirmed
  with user, the fifth pill is mutually exclusive with the status pills like
  the existing four.
- No shared/household favourites — this app has separate per-user libraries
  today and that isn't changing as part of this feature.
