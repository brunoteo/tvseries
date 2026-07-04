'use client'

import { useTransition } from 'react'
import { removeShowFromLibrary } from './actions'

export function RemoveCardButton({
  showId,
  name,
}: {
  showId: string
  name: string
}) {
  const [isPending, startTransition] = useTransition()

  function handleClick(event: React.MouseEvent) {
    event.preventDefault()
    event.stopPropagation()

    const confirmed = window.confirm(
      `Remove "${name}"? This deletes all watch progress.`,
    )
    if (!confirmed) return

    startTransition(async () => {
      await removeShowFromLibrary(showId)
    })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      aria-label={isPending ? 'Removing from library' : 'Remove from library'}
      className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full backdrop-blur-sm transition active:scale-[0.9] disabled:opacity-50"
      style={{ background: 'rgba(25,22,16,.7)' }}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#e76868"
        strokeWidth="2.2"
        className={isPending ? 'animate-pulse' : undefined}
      >
        <path d="M3 6h18" />
        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      </svg>
    </button>
  )
}
