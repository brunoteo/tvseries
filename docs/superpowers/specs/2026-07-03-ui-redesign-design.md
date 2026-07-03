# UI redesign — design spec

## Context

The app's UI has grown organically through prior phases (dashboard, library, search, show detail) using plain, ungrouped Tailwind `neutral-950` styling with no shared design tokens and no persistent navigation. The user commissioned a visual redesign in claude.ai/design ("Mobile-first UI review" project, file `TV Tracker - Redesign.dc.html`), pulled into this session via the `DesignSync` MCP tool. It specifies a dark, warm, editorial look across the app's 5 real screens (Login, Dashboard, Library, Search, Show Detail), mocked as 390px mobile frames with a persistent bottom tab bar. This spec translates that mock into a concrete plan for the existing Next.js app — no data/lib/server-action files change, this is presentation-layer only.

## Decisions locked in during brainstorming

- **Branding**: keep the app's current generic identity. Do not adopt the mock's "Reel" wordmark/name anywhere (title, login screen, etc).
- **Dashboard greeting**: "Good evening" (time-of-day only) with no personal name — the schema has no display-name field, and inventing one from the email local-part was rejected in favor of simplicity.
- **Continue-watching hero**: only the single most-recent in-progress show gets the large hero treatment; any additional in-progress shows render as small, control-less thumbnails below it. Exactly 1 item → hero only, no thumb row. 0 items → keep the existing "Nothing to continue" empty-state copy, restyled to match the new palette.
- **Wide viewports**: the mock only specifies 390px phone frames. Rather than invent unspecified tablet/desktop layouts, the app renders a centered, phone-width (`max-w-md`) column at any viewport size — it reads like a phone screen even in a wide desktop browser. This is the simplest, most faithful-to-mock option and avoids inventing reflow behavior the design doesn't cover.

## Design tokens

Extracted from the mock's inline styles, to be encoded once as Tailwind v4 `@theme` vars in `globals.css` (app is dark-only — the existing `prefers-color-scheme` light/dark toggle is dropped):

| Token | Value | Use |
|---|---|---|
| `--color-base` | `#191610` | page/app background |
| surface overlays | `rgba(255,255,255,.03)` / `.06` | cards / chips & inputs |
| borders | `rgba(255,255,255,.06–.12)` | hairlines, depending on context |
| `--color-gold` | `#e7b768` | primary actions, active nav/tab state, progress fill; pairs with `#241f14` text on top of it |
| text primary | `#f4f1ea` | headings, primary copy |
| text secondary | `#c9c3b8` | secondary copy |
| text body | `#a8a29a` | body copy |
| text muted | `#8f8a80` | labels, meta |
| text faint | `#7c7568` | least prominent meta (dates, placeholders) |

**Fonts** (both via `next/font/google`, same pattern as the current `layout.tsx`):
- `Geist` (weights 400/500/600) — all UI text, replaces the current `Geist` sans usage.
- `Instrument Serif` (weight 400, normal + italic) — display headings and titles only (`h1`s, show titles, hero titles). New addition.

**Icons**: inline SVGs copied directly from the mock (home / library-grid / search / chevron-left / refresh / check). No icon library exists in the project today and none is added.

**Fallback art**: the mock's diagonal-stripe "poster" placeholder pattern becomes a small `.poster-fallback` utility class in `globals.css`, applied only when `posterUrl`/`backdropUrl` is null (real TMDB images are used whenever available, unchanged).

## App shell

- `src/app/layout.tsx`: swap `Geist`/`Geist_Mono` for `Geist` + `Instrument Serif`; set base bg/text on `<body>`; wrap `children` in the centered `max-w-md` mobile-shell column (full-bleed on small screens, centered on wide ones) with bottom padding clearing the fixed tab bar; render `<TabBar />`.
- `src/app/tab-bar.tsx` (new, client component): `usePathname()`-driven bottom nav — Home / Library / Search, gold active state, `null` render on `/login`. Fixed to the viewport bottom; inner content constrained to the same `max-w-md` column as the shell.

## Screens

**Login** (`src/app/login/page.tsx`) — real `<form action={login}>` and `name="email"`/`name="password"` inputs unchanged; restyle only: gradient/poster-texture panel background, serif "Welcome back." headline, translucent rounded inputs, gold pill submit button, restyled error banner. No wordmark.

**Dashboard** (`src/app/page.tsx`, `src/app/continue-watching-card.tsx`) — greeting is "Good evening"/"Good morning"/"Good afternoon" (time-of-day, server-computed), no name. Continue-watching: first entry renders as a hero (backdrop image, gradient overlay, serif title, "Next · SxEy — episode name", gold "Resume" link to `/show/[tmdbId]`, circular mark-watched button reusing the existing `markEpisodeWatched` transition); remaining entries render as small 2-up poster thumbnails (`Link` only, no action — matches the mock, which puts no controls on thumbs). `ContinueWatchingCard` is restructured into a hero variant + thumb markup (implementer's call whether that's a `variant` prop or a split component) without touching the `markEpisodeWatched` call itself. Recently-aired keeps its existing data/logic, restyled to the mock's row layout (small rounded thumb, title line, date right-aligned).

**Library** (`src/app/library/page.tsx`) — same `FILTERS`/query-param logic, restyled: serif "Library" header + count subtitle, chip row (gold solid active / translucent outline inactive), 2-col poster grid with gold % badge + thin progress bar overlay + a status label under the title (reuse `FILTERS` labels for the mapping rather than duplicating strings).

**Search** (`src/app/search/page.tsx`, `search-form.tsx`) — same debounce/add/error state logic, restyled: serif "Search" header, icon+input field, results as a vertical list (not grid) with a 62×93 thumb, title, year only (the API doesn't return a network field, so none is invented), and a gold "＋ Add" / outline "In library ✓" pill matching existing `alreadyAdded` logic.

**Show detail** (`src/app/show/[tmdbId]/page.tsx`, `seasons-accordion.tsx`, `status-select.tsx`, `refresh-button.tsx`) — full-bleed backdrop with gradient fade, circular back button, overlapping poster + serif title anchored at the backdrop's bottom edge, restyled overview/progress bar. `StatusSelect` stays a real `<select>` (native a11y/behavior preserved), visually reskinned as a gold pill via `appearance-none` + custom chevron. `RefreshButton` becomes icon-only (circular refresh glyph), disabled/opacity state while pending, `aria-label` replacing the now-hidden text. `SeasonsAccordion` season cards restyled per mock (its "Mark all" pill reuses the existing `handleSeasonToggle` call unchanged); episode rows keep a real `<input type="checkbox">` for state/`onChange`, visually hidden and reskinned via a sibling/`peer` element as a gold check-circle (watched) or outlined circle (unwatched).

## Error handling

No new error paths are introduced. Existing error states (login failure banner, search fetch failure, add-to-library failure) are restyled to the new palette but keep their current trigger conditions and copy.

## Testing

- Manual walk of all 5 routes at ~390px and again at desktop width: login submit + error state; dashboard hero Resume link + mark-watched action; library filter chips + grid navigation; search debounce + add + already-added state; show detail status select, refresh button, season "mark all", and individual episode checkboxes — confirming every one still fires its existing server action (`login`, `markEpisodeWatched`, `addShowToLibrary`, `updateWatchStatus`, `refreshShowFromTmdb`, `toggleSeasonWatched`, `toggleWatched`).
- `npm run test` (vitest) — styling-only change, no lib/action logic touched, expect no regressions.
- `npm run lint`.

## Files touched

`src/app/globals.css`, `src/app/layout.tsx`, `src/app/tab-bar.tsx` (new), `src/app/login/page.tsx`, `src/app/page.tsx`, `src/app/continue-watching-card.tsx`, `src/app/library/page.tsx`, `src/app/search/page.tsx`, `src/app/search/search-form.tsx`, `src/app/show/[tmdbId]/page.tsx`, `src/app/show/[tmdbId]/seasons-accordion.tsx`, `src/app/show/[tmdbId]/status-select.tsx`, `src/app/show/[tmdbId]/refresh-button.tsx`.
