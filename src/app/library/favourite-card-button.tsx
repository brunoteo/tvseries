'use client'

import { useState, useTransition } from 'react'
import { toggleFavouriteFromLibrary } from './actions'

export function FavouriteCardButton({
  showId,
  isFavourite: initialIsFavourite,
}: {
  showId: string
  isFavourite: boolean
}) {
  const [isFavourite, setIsFavourite] = useState(initialIsFavourite)
  const [isPending, startTransition] = useTransition()

  function handleClick(event: React.MouseEvent) {
    event.preventDefault()
    event.stopPropagation()

    const next = !isFavourite
    setIsFavourite(next)
    startTransition(async () => {
      await toggleFavouriteFromLibrary(showId, next)
    })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      aria-label={isFavourite ? 'Remove from favourites' : 'Add to favourites'}
      className="absolute right-2.5 bottom-2.5 flex h-6 w-6 items-center justify-center rounded-full backdrop-blur-sm transition active:scale-[0.9] disabled:opacity-50"
      style={{ background: 'rgba(25,22,16,.7)' }}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill={isFavourite ? '#e7b768' : 'none'}
        stroke={isFavourite ? '#e7b768' : '#c9c3b8'}
        strokeWidth="2.2"
      >
        <path d="M12 2.5l2.9 6.4 6.9.7-5.2 4.7 1.5 6.9-6.1-3.6-6.1 3.6 1.5-6.9-5.2-4.7 6.9-.7z" />
      </svg>
    </button>
  )
}
