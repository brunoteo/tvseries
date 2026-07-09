'use client'

import { useState, useTransition } from 'react'
import { toggleFavourite } from './actions'

export function FavouriteButton({
  showId,
  tmdbId,
  initialIsFavourite,
}: {
  showId: string
  tmdbId: number
  initialIsFavourite: boolean
}) {
  const [isFavourite, setIsFavourite] = useState(initialIsFavourite)
  const [isPending, startTransition] = useTransition()

  function handleClick() {
    const next = !isFavourite
    setIsFavourite(next)
    startTransition(async () => {
      await toggleFavourite(showId, tmdbId, next)
    })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      aria-label={isFavourite ? 'Remove from favourites' : 'Add to favourites'}
      className={`flex w-[50px] items-center justify-center rounded-[13px] border transition active:scale-[0.96] disabled:opacity-50 ${
        isFavourite
          ? 'border-[rgba(231,183,104,.35)] bg-[rgba(231,183,104,.14)] hover:bg-[rgba(231,183,104,.2)]'
          : 'border-border bg-surface-strong hover:bg-white/[0.03]'
      }`}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill={isFavourite ? '#e7b768' : 'none'}
        stroke={isFavourite ? '#e7b768' : '#c9c3b8'}
        strokeWidth="1.8"
      >
        <path d="M12 2.5l2.9 6.4 6.9.7-5.2 4.7 1.5 6.9-6.1-3.6-6.1 3.6 1.5-6.9-5.2-4.7 6.9-.7z" />
      </svg>
    </button>
  )
}
