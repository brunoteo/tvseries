'use client'

import { useTransition } from 'react'
import { removeShowFromLibrary } from './actions'

export function RemoveButton({
  showId,
  name,
}: {
  showId: string
  name: string
}) {
  const [isPending, startTransition] = useTransition()

  function handleClick() {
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
      className="flex w-[50px] items-center justify-center rounded-[13px] border border-[rgba(231,104,104,.35)] bg-[rgba(231,104,104,.14)] transition active:scale-[0.96] hover:bg-[rgba(231,104,104,.2)] disabled:opacity-50"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#e76868"
        strokeWidth="1.8"
        className={isPending ? 'animate-pulse' : undefined}
      >
        <path d="M3 6h18" />
        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
      </svg>
    </button>
  )
}
