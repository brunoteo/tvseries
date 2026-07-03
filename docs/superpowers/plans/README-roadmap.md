# TV Series Tracker — Implementation Roadmap

Design spec: [`../specs/2026-07-02-tvseries-tracker-design.md`](../specs/2026-07-02-tvseries-tracker-design.md)

The MVP is built in five sequential phases. Each phase ends with working,
runnable software. Plans are written **one at a time, just before execution**, so
each plan can pin the exact function signatures and file paths the previous phase
actually produced.

| # | Phase | Delivers | Milestone | Plan |
|---|-------|----------|-----------|------|
| 1 | **Foundation & Auth** | Supabase client wiring, env config, auth middleware, login page, protected app shell | Log in; unauthenticated users are redirected to `/login` | `2026-07-02-phase-1-foundation-auth.md` |
| 2 | **Data model & library service** | DB migrations (`shows`, `episodes`, `watched_episodes` + RLS); library service functions (add / progress / next-unseen / mark) with tests — no UI | Core watch-state logic proven by tests | `2026-07-02-phase-2-data-model-library-service.md` |
| 3 | **TMDB client, Search & Add** | Typed TMDB client; search endpoint + debounced search page; add-to-library flow | Search TMDB and add a show — it lands in the DB | `2026-07-03-phase-3-tmdb-search-add.md` |
| 4 | **Show detail & tracking** | Show detail page; seasons accordion; episode/season watched toggles; status selector; progress bar; refresh button | Track a show end to end | `2026-07-03-phase-4-show-detail-tracking.md` |
| 5 | **Library & Dashboard** | Library grid with filters + progress overlays; dashboard (Continue Watching, Recently Aired) | Full MVP | `2026-07-03-phase-5-library-dashboard.md` |

## Notes

- **Ordering rationale:** Auth first (everything is gated). Data model + service
  before any feature UI, so the tested logic layer exists before pages consume it.
  Search/Add before detail/tracking, since you can't track a show you haven't added.
  Library + Dashboard last, since they aggregate over everything else.
- Each phase is committed incrementally (TDD, frequent commits).
- Accounts needed before Phase 1 execution: a **Supabase project** (URL + keys) and
  a **TMDB API key** (needed from Phase 3 on).
