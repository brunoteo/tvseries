# Upcoming Episodes + TMDB Ratings Design

## Problem

Two gaps: (1) no way to see what's airing soon across the library without
opening each show, (2) no quality signal (TMDB rating) anywhere, so there's
no way to gauge "is this worth watching" from the app itself.

TMDB is used on the free tier — any design must not add new API calls.

## Feature 1: Upcoming Episodes

### Data layer

New `src/lib/library/upcoming-aired.ts`, mirroring
`src/lib/library/recently-aired.ts` almost exactly:

```ts
export interface UpcomingAiredItem {
  show: Show
  episode: Episode
}

const DEFAULT_WINDOW_DAYS = 14

export async function getUpcomingAired(
  supabase: SupabaseClient<Database>,
  windowDays: number = DEFAULT_WINDOW_DAYS,
): Promise<UpcomingAiredItem[]> {
  const tomorrow = isoDateDaysAgo(-1)
  const until = isoDateDaysAgo(-windowDays)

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
  // same error handling / join-by-map pattern as getRecentlyAired
}
```

Differences from `getRecentlyAired`: date range is tomorrow..+windowDays
(not today..-windowDays), order ascending (soonest first), and shows are
filtered to `watch_status <> 'dropped'` (recently-aired has no such filter
today — left as is, out of scope here).

This is a pure DB read. `episodes.air_date` already holds future dates for
every season already snapshotted via add/refresh — no TMDB call involved.
A show whose next season hasn't been announced/fetched yet simply won't
appear until its next refresh picks up new episodes.

### UI

`src/app/page.tsx` gains a new section, same list markup as "Recently
aired" (poster thumb, name, `S{n} E{n}`, episode name, air date), placed
between "Continue watching" and "Recently aired". Empty state: "Nothing
airing in the next two weeks."

`getStatLine` is unaffected — it's out of scope for this feature (no
request to fold upcoming counts into the greeting line).

### Testing

New `src/lib/library/upcoming-aired.test.ts`, mirroring
`recently-aired.test.ts`: episode inside window appears, episode past the
window/before tomorrow is excluded, episode belonging to a `dropped` show
is excluded, ordering is ascending by air date.

## Feature 2: TMDB Ratings

### Schema

New migration `add_vote_average_to_shows_and_episodes`:

```sql
alter table public.shows
  add column vote_average numeric,
  add column vote_count integer;

alter table public.episodes
  add column vote_average numeric,
  add column vote_count integer;
```

Both nullable, no default. Existing rows stay `null` until their show is
next refreshed (confirmed with user: no backfill script, to keep TMDB call
volume at zero for this rollout).

### TMDB client plumbing

`src/lib/tmdb/client.ts`:
- `RawShowDetailsResponse` gains `vote_average: number`, `vote_count: number`.
- `RawSeasonDetailsResponse.episodes[]` items gain the same two fields.
- `getShowDetails` maps them onto the returned `TmdbShowDetails`.
- `getSeasonDetails` maps them onto each `TmdbEpisode`.

Both endpoints (`/tv/{id}`, `/tv/{id}/season/{n}`) are already called on
add and on refresh — this only reads two extra fields already present in
the response body. No new requests.

`src/lib/tmdb/types.ts`: `TmdbShowDetails` and `TmdbEpisode` each gain
`voteAverage: number | null` and `voteCount: number | null`.

`src/lib/library/types.ts`: `NewShowInput` and `NewEpisodeInput` gain the
same two fields.

`src/lib/tmdb/to-new-show-input.ts`: passes `voteAverage`/`voteCount`
through on both the show and each episode.

### SQL functions

`add_show_with_episodes` and `refresh_show_with_episodes` (new migration,
`create or replace function`) each gain two new parameters,
`p_vote_average numeric` and `p_vote_count integer`, written to
`shows.vote_average`/`vote_count` on insert/update. The episodes jsonb
payload gains `vote_average`/`vote_count` keys, inserted/upserted the same
way as `runtime` is today (including in `refresh_show_with_episodes`'s
`on conflict ... do update set` clause).

`src/lib/library/add-show.ts` and `src/lib/library/refresh-show.ts`: pass
the two new fields through their `supabase.rpc(...)` calls.

### Display

**Show detail page** (`src/app/show/[tmdbId]/page.tsx`): rating badge next
to the year/genres line under the title, e.g. `★ 8.4`, gold star matching
the existing gold accent color. Omitted entirely when `vote_average` is
`null`.

**Library card** (`src/app/library/page.tsx`): small rating badge on the
poster, bottom-left corner (top-left has the progress-%, top-right has
`RemoveCardButton`, bottom-right has `FavouriteCardButton` — bottom-left is
open). Same omit-when-null rule.

**Seasons accordion** (`src/app/show/[tmdbId]/seasons-accordion.tsx`):
each episode row gains `★ {rating}` next to the air date, only rendered
when the episode has a non-null `vote_average` (unaired/just-aired
episodes routinely have zero votes on TMDB, showing "★ 0.0" would be
misleading).

### Testing

`src/lib/tmdb/client.test.ts` (if present) / `to-new-show-input.test.ts`:
assert `vote_average`/`vote_count` from a raw TMDB payload flow through to
`voteAverage`/`voteCount` on the mapped types.

`src/lib/library/add-show.test.ts` and `refresh-show.test.ts`: assert a
show/episode's `vote_average` round-trips through the RPC call into the DB
row.

No new component tests, matching the project's current coverage level
(server-side data-layer tests only, no UI test suite).

## Out of scope

- No backfill of ratings for shows already in the library — populates
  lazily on next refresh, confirmed with user.
- No user-entered ratings/reviews — TMDB's aggregate score only.
- No sort/filter by rating anywhere (library grid, upcoming list).
- No push notifications for upcoming episodes — this is a passive list on
  Home, not an alert.
- `recently-aired.ts`'s existing lack of a `dropped`-show filter is left
  unchanged; only the new `upcoming-aired.ts` filters dropped shows.
