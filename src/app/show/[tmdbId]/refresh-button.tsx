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
      aria-label={isPending ? 'Refreshing from TMDB' : 'Refresh from TMDB'}
      className="flex w-[50px] items-center justify-center rounded-[13px] border border-border bg-surface-strong transition active:scale-[0.96] hover:bg-white/[0.03] disabled:opacity-50"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#c9c3b8"
        strokeWidth="1.8"
        className={isPending ? 'animate-spin' : undefined}
      >
        <path d="M21 12a9 9 0 1 1-3-6.7" />
        <path d="M21 4v4h-4" />
      </svg>
    </button>
  )
}
