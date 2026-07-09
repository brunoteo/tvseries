# TV Series Tracker

Personal TV show tracking app: search shows via TMDB, add to library, track watch status per episode, mark favourites, and view watch stats. Built with Next.js and Supabase.

## Features

- TMDB search to find and add shows
- Per-show, per-episode watch-status tracking
- Personal library dashboard
- Favourite shows
- Watch stats page

## Tech stack

- [Next.js](https://nextjs.org) (App Router)
- [Supabase](https://supabase.com) (Postgres, Auth)
- TypeScript, Tailwind CSS
- [Vitest](https://vitest.dev) for tests

## Getting started

### Prerequisites

- Node.js + [pnpm](https://pnpm.io)
- [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) (for local dev DB)
- A [TMDB](https://www.themoviedb.org/settings/api) API key (v3 auth)

### Setup

```bash
pnpm install

# copy env templates and fill in real values
cp .env.example .env.local
cp .env.test.example .env.test.local
```

`.env.local` needs your Supabase project URL/key and TMDB API key — see `.env.example` for the exact variables. `.env.test.local` needs a local Supabase stack's credentials (from `pnpm db:start`) for running tests.

### Local Supabase stack

```bash
pnpm db:start   # starts local Supabase (Docker)
pnpm db:reset   # applies migrations + seed data
pnpm db:stop
```

### Run the app

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

### Tests

```bash
pnpm test
```

## Scripts

| Script | Description |
| --- | --- |
| `pnpm dev` | Start dev server |
| `pnpm build` | Production build |
| `pnpm start` | Start production server |
| `pnpm lint` | Lint |
| `pnpm test` | Run test suite |
| `pnpm db:start` / `db:stop` | Start/stop local Supabase |
| `pnpm db:reset` | Reset local DB to migrations + seed |
| `pnpm db:types` | Regenerate Supabase TypeScript types |

## License

MIT — see [LICENSE](LICENSE).
