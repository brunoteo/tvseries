# Remove Series Design

## Problem

Once a series is added to the library, there is no way to remove it. The
`shows` table supports deletion (RLS grants `delete`, `episodes` /
`watched_episodes` cascade on delete), but no application code calls it.

## Goal

Let a user permanently remove a show from their library, from either the
show detail page or the library grid.

## Data layer

New `src/lib/library/remove-show.ts`:

```ts
export async function removeShow(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<void> {
  const { error } = await supabase.from('shows').delete().eq('id', showId)

  if (error) {
    throw new Error(`Failed to remove show: ${error.message}`)
  }
}
```

Cascading deletes on `episodes` and `watched_episodes` handle cleanup of
related rows. RLS scopes the delete to the caller's own show.

## Server actions

Two thin wrappers over `removeShow`, following the existing per-route
`actions.ts` convention (each route's actions file wraps shared `lib/library`
functions with its own revalidate/redirect behavior).

`src/app/show/[tmdbId]/actions.ts` (add):

```ts
export async function removeShowFromLibrary(showId: string): Promise<void> {
  const supabase = await createClient()
  await removeShow(supabase, showId)
  revalidatePath('/library')
  redirect('/library')
}
```

Redirect is required: the show detail page 404s once its row is gone.

`src/app/library/actions.ts` (new file):

```ts
'use server'

import { revalidatePath } from 'next/cache'
import { removeShow } from '@/lib/library/remove-show'
import { createClient } from '@/lib/supabase/server'

export async function removeShowFromLibrary(showId: string): Promise<void> {
  const supabase = await createClient()
  await removeShow(supabase, showId)
  revalidatePath('/library')
}
```

No redirect — the user stays on the library page; the grid loses the card
via the same automatic RSC refresh that `updateWatchStatus` already relies
on.

## UI

**Show detail page**: new `src/app/show/[tmdbId]/remove-button.tsx`, a
client component sibling to `refresh-button.tsx`. Same 50px icon-button
shape, danger-tinted (red/rose border and icon instead of neutral gold/gray).
Added to the existing button row:

```tsx
<div className="flex gap-2.5">
  <StatusSelect .../>
  <RefreshButton .../>
  <RemoveButton showId={show.id} name={show.name} />
</div>
```

Click handler: `window.confirm('Remove "<name>"? This deletes all watch
progress.')`; on confirm, `startTransition(() => removeShowFromLibrary(showId))`.
Trash icon SVG. `isPending` disables the button and shows a spinner, matching
`RefreshButton`.

**Library card**: new `src/app/library/remove-card-button.tsx`, a client
component. Small circular icon button absolutely positioned top-right of the
poster (mirrors the existing progress-percent badge, which sits top-left).
Since the card is wrapped in a `<Link>`, the click handler must call
`e.preventDefault()` and `e.stopPropagation()` before confirming/dispatching,
otherwise the click also navigates to the show page.

## Error handling

`removeShow` throws on a Supabase error; both actions let the error
propagate uncaught, consistent with every other action in the codebase (none
currently try/catch). A `window.confirm` cancel is a no-op — nothing is
called. No optimistic UI; the button just reflects pending state during the
transition.

## Testing

New `src/lib/library/remove-show.test.ts`, mirroring the existing
integration-test convention (`watch-status.test.ts` et al. — real Supabase
test instance via `createTestUserClient`, no mocking):

- Happy path: add a show, remove it, assert the row is gone (and, if
  cheap to check, that its episodes are gone too via cascade).
- RLS ownership: show owned by user A, user B calls `removeShow` on it,
  assert the show still exists for user A.

No new component/e2e tests, matching the project's current coverage level
(server actions and client components are untested elsewhere too).
