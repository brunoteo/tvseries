# UI Polish Pass — Design

**Status:** Approved
**Scope:** Presentation-only polish on top of the already-shipped redesign (`2026-07-03-ui-redesign-design.md`). Zero changes to data-layer, server actions, or business logic.

## Goal

The initial redesign (5 screens: Login, Dashboard, Library, Search, Show Detail) is live. This pass addresses three things identified in a screenshot review:

1. The dashboard header is just a bare greeting ("Good morning") with no information or purpose.
2. Nothing in the app animates — every button, card, and tab has an instant on/off state, which reads as unfinished.
3. A full audit of all 5 screens for spacing/contrast/consistency surfaced two accessibility gaps worth fixing alongside the animation work (same files, same PR).

## 1. Dashboard header — stat line

Replace the single-line greeting with a two-line block:

```
{greeting}
{statLine}
```

`greeting` is unchanged (`getGreeting`, time-of-day only, no personal name — locked decision from the original spec).

`statLine` is computed from data the dashboard already fetches — **no new queries**:
- `inProgressCount = continueWatching.length`
- `newEpisodesCount = recentlyAired.length`

Copy rules (singular/plural handled per count):

| inProgressCount | newEpisodesCount | Text |
|---|---|---|
| >0 | >0 | `"{n} in progress · {m} new episode(s)"` |
| >0 | 0 | `"{n} show(s) in progress"` |
| 0 | >0 | `"{m} new episode(s) aired"` |
| 0 | 0 | `"All caught up"` |

Styling: stat line sits directly under the greeting, small/muted text (consistent with existing `text-muted` tier), no new color tokens needed.

## 2. Motion system

**Approach:** plain Tailwind CSS transition utilities. No animation library (Framer Motion, etc.) is added — the scope (button/card hover+press feedback, no page transitions) doesn't need spring physics or orchestration, and it keeps the bundle and dependency surface unchanged, consistent with how the rest of this codebase avoids adding libraries for things Tailwind already covers.

Rules, applied globally wherever a button/link/card is interactive:
- **Buttons** (any `<button>` or button-styled `<Link>`): `transition-transform duration-150 active:scale-[0.96]`, plus a subtle hover brighten (border or background lightens slightly) on non-touch devices via `hover:` classes.
- **Cards / posters / hero** (anything wrapping a `<Link>` to a show): `transition-transform duration-200 hover:scale-[1.015] active:scale-[0.98]`.
- **Color/background transitions** (filter chips, row highlights, focus borders): `transition-colors duration-150`.
- **Reduced motion:** add to `globals.css`:
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      transition-duration: 0.001ms !important;
      animation-duration: 0.001ms !important;
    }
  }
  ```

## 3. Per-screen changes

- **Dashboard** (`page.tsx`, `continue-watching-card.tsx`): header per §1. Hero card, "▶ Resume" link, "✓" mark-watched button, and thumb cards get hover/press transitions per §2.
- **Library** (`library/page.tsx`): poster cards get hover/press transitions. Filter chips get `transition-colors` + `active:scale-[0.96]`.
- **Search** (`search-form.tsx`): "＋ Add" button hover/press. Result rows get `hover:bg-white/[0.02] transition-colors`. Search input gets `transition-shadow` plus a visible focus ring (see §4 — it currently has none).
- **Login** (`login/page.tsx`): email/password inputs get `transition-colors` on their focus border (currently snaps instantly). Submit button hover/press.
- **Show detail** (`page.tsx`, `status-select.tsx`, `refresh-button.tsx`, `seasons-accordion.tsx`): back button and refresh button hover/press (refresh's existing spin-on-pending is unchanged). Status select gets hover/press + focus ring. Season header row gets a hover background. The expand/collapse indicator changes from a glyph swap (▾/▸) to a single chevron icon rotated via `transition-transform` (0deg collapsed → 90deg expanded) for smooth motion instead of an instant character swap. "Mark all"/"Mark unwatched" pill gets hover/press. Episode check-circle gets a small `transition-transform` scale-pop when toggled to watched.
- **Tab bar** (`tab-bar.tsx`): active-tab color change gets `transition-colors duration-200` instead of an instant swap.

## 4. Accessibility fixes (bundled — same files, one-line additions)

Surfaced during the full-screen audit; not scope creep since they're single-line changes in files already being touched:

1. **Search input** (`search-form.tsx`): uses `outline-none` with no replacement focus indicator — keyboard users get no visible focus state. Fix: add `focus:ring-2 focus:ring-gold/40`.
2. **Seasons accordion episode row** (`seasons-accordion.tsx`): the real `<input type="checkbox">` is `sr-only`, and the custom check-circle span has no focus-visible style, so keyboard-tabbing to an episode row shows nothing. Fix: add a focus ring to the label when its child input is focused (`:focus-within` on the `<label>`, e.g. `focus-within:ring-2 focus-within:ring-gold/40 rounded-lg`).

## Non-goals

- No page/route transition animations (explicitly excluded from scope).
- No new npm dependencies.
- No changes to `src/lib/**`, `*/actions.ts`, or any Supabase query.
- No changes to layout/spacing beyond what's needed for the header's second line.

## Self-review

- **Placeholder scan:** none — every rule above has concrete values (durations, scale factors, copy table).
- **Consistency:** motion durations/scale values are uniform per element type across all 5 screens; no screen invents its own values.
- **Ambiguity check:** header stat-line copy has an explicit rule for all 4 count combinations, including the zero/zero case ("All caught up") which the original ask didn't cover.
- **Scope:** 11 files touched (`page.tsx`, `continue-watching-card.tsx`, `library/page.tsx`, `search-form.tsx`, `login/page.tsx`, `show/[tmdbId]/page.tsx`, `status-select.tsx`, `refresh-button.tsx`, `seasons-accordion.tsx`, `tab-bar.tsx`, `globals.css`) — presentation-only, matches the original redesign's boundary.
