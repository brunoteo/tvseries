'use client'

import { useTransition } from 'react'
import { refreshShowFromTmdb } from './actions'

export function RefreshButton({
  showId,
  tmdbId,
}: {
  showId: string
  tmdbId: number
}) {
  const [isPending, startTransition] = useTransition()

  function handleClick() {
    startTransition(async () => {
      await refreshShowFromTmdb(showId, tmdbId)
    })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      className="rounded-md border border-neutral-700 px-3 py-1.5 text-sm text-neutral-100 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {isPending ? 'Refreshing…' : 'Refresh from TMDB'}
    </button>
  )
}
