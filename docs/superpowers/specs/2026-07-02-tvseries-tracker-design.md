# TV Series Tracker — Design

**Date:** 2026-07-02
**Status:** Approved

A personal web app to search TV shows, add them to a private library, and track
watch progress at the episode level, with a dashboard surfacing what to watch next.

## Decisions

- **Auth model:** Single user behind a login. Supabase Auth (email/password), one
  account. Safe to deploy publicly. Data is scoped by `user_id` so multi-user is a
  later addition, not a rewrite.
- **TMDB data strategy:** Snapshot on add. Show metadata + full episode list are
  copied into Supabase when a show is added. Library and tracking run entirely from
  our own DB. TMDB is touched only for *search* and *manual refresh*.
- **Look & feel:** Cinematic, dark, poster-forward. Leans on TMDB artwork.

## Stack

- Next.js 16 (App Router) + React 19 + Tailwind v4 (already scaffolded).
- Supabase (Postgres + Auth).
- TMDB REST API.
- Deploy target: Vercel + Supabase cloud.

> Note: This project uses a Next.js build with breaking changes from common
> knowledge. Verify Next.js specifics against the bundled docs
> (`node_modules/next/dist/docs/`) and use the `context7` MCP server for library
> APIs (Next.js, shadcn/ui, Tailwind) during implementation.

## Architecture

TMDB calls happen **server-side only** — the API key stays on the server (Route
Handlers / Server Actions), never shipped to the browser. Supabase is the source of
truth for the library; once a show is added, every page reads from Supabase. Auth is
enforced via Supabase middleware; the login page is the only public route.

Three logical layers, each with one clear purpose:

1. **TMDB client** — a small typed module wrapping the TMDB endpoints we use
   (search, show details, season details). One place, easy to test/mock. Knows only
   how to fetch from TMDB.
2. **Library service** — functions that read/write Supabase data (add show, set
   status, toggle episode watched, mark season, compute progress, next-unseen).
   All watch-state logic lives here. Knows only the database.
3. **UI** — server components for reads; server actions / route handlers for writes.

The "add a show" flow is the one place the TMDB client and library service meet.

## Data model (Supabase)

Everything scoped to `user_id` with row-level security. TMDB IDs are join keys.

### `shows` — one row per show in the library (the snapshot)
- `id` (uuid, pk), `user_id` (fk → auth.users)
- `tmdb_id` (int), `name`, `overview`, `poster_path`, `backdrop_path`
- `status` (TMDB's: "Returning Series" / "Ended" / "Canceled")
- `first_air_date`, `genres` (jsonb or text[])
- `watch_status` (enum: `watching` / `plan_to_watch` / `completed` / `dropped`)
- `added_at`, `last_refreshed_at`
- unique (`user_id`, `tmdb_id`) — can't add the same show twice

### `episodes` — snapshotted episode list per show
- `id` (uuid, pk), `show_id` (fk → shows), `user_id` (fk, denormalized for RLS)
- `tmdb_episode_id` (int), `season_number`, `episode_number`
- `name`, `overview`, `air_date`, `still_path`, `runtime`
- unique (`show_id`, `season_number`, `episode_number`)

### `watched_episodes` — tracking state (one row = one watched episode)
- `episode_id` (fk → episodes), `user_id` (fk)
- `watched_at` (timestamp)
- unique (`user_id`, `episode_id`)

### Rationale & derived values
- Watch-state is its own table (not a boolean on `episodes`): marking a season is a
  bulk insert, un-watching is a delete, progress is a `COUNT`.
- **Progress** = `watched_episodes` count vs. `episodes` count for a show. Computed
  (SQL view or query), never stored.
- **Up Next** = for each `watching` show, the earliest episode (by season_number,
  then episode_number) with `air_date <= today` and no `watched_episodes` row.
- **Recently Aired** = episodes across the library with `air_date` in the last
  ~14 days.
- Seasons are not a separate table — a season is a `season_number` grouping of
  episodes.
- **Specials (season 0):** stored and shown in the accordion, but excluded from
  progress math (so a special doesn't produce "60/61").

## Pages & features

All surfaces are dark / cinematic.

1. **Login** (`/login`) — only public route. Supabase email/password. Middleware
   redirects unauthenticated users here.
2. **Dashboard** (`/`):
   - **Continue Watching** — a card per `watching` show showing its next unseen
     episode (poster, "S2E4 · Title"), with one-click "mark watched" that advances.
   - **Recently Aired** — episodes from tracked shows aired in the last ~14 days.
   - Quick entry into the full library.
3. **Search** (`/search`) — debounced search → grid of TMDB results (poster, title,
   year). Each result indicates if already in library; otherwise an "Add" button
   that snapshots it.
4. **Show detail** (`/show/[tmdbId]`):
   - Backdrop hero with poster, title, status badge, genres, synopsis.
   - Progress bar ("24/62 episodes").
   - `watch_status` selector.
   - Seasons accordion; each episode row has title, air date, overview, watched
     toggle. "Mark entire season watched" per season.
   - "Refresh from TMDB" button (re-snapshots metadata + episodes).
5. **Library** (`/library`) — poster grid filterable by `watch_status` (tabs:
   All / Watching / Plan / Completed / Dropped), each poster overlaid with a
   progress bar.

## TMDB integration

Endpoints (server-side only, key in env var):
- `GET /search/tv` — search.
- `GET /tv/{id}` — show details + season list.
- `GET /tv/{id}/season/{n}` — full episode list for a season.

**Add-to-library flow:** fetch show details → for each season fetch its episodes →
insert `shows` row + all `episodes` rows in one transaction (season 0 stored but
excluded from progress). Several TMDB calls at add-time; acceptable as a one-off.

**Refresh flow:** same fetch, then upsert — new episodes added, existing metadata
updated, `last_refreshed_at` bumped. `watched_episodes` untouched (they key off
episode identity, so re-snapshotting never loses progress).

**Images:** TMDB gives relative paths; build full URLs with the TMDB image base +
size. Next.js `<Image>` with the TMDB domain allowlisted.

**Rate limits / failure:** search debounced. If TMDB fails mid-add, the transaction
rolls back — never a half-added show.

## Testing

- **TMDB client** — unit tests with mocked HTTP (fixture JSON); no live calls.
- **Library service** — watch-state logic (progress math, next-unseen, season-mark)
  tested against a test schema. Most coverage lives here.
- **Season 0 exclusion & progress edge cases** — explicitly tested (all watched,
  none watched, specials present).
- TDD per project skills during implementation.

## Explicitly out of MVP scope

- Push / browser notifications (Recently Aired is in-app only).
- Ratings, reviews, personal notes.
- Statistics / insights (hours watched, etc.).
- Social features, sharing, multiple libraries.
