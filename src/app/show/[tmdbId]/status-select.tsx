'use client'

import { useState, useTransition } from 'react'
import { updateWatchStatus } from './actions'
import type { WatchStatus } from '@/lib/library/types'

const STATUS_OPTIONS: { value: WatchStatus; label: string }[] = [
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan to Watch' },
  { value: 'completed', label: 'Completed' },
  { value: 'dropped', label: 'Dropped' },
]

export function StatusSelect({
  showId,
  tmdbId,
  initialStatus,
}: {
  showId: string
  tmdbId: number
  initialStatus: WatchStatus
}) {
  const [status, setStatus] = useState<WatchStatus>(initialStatus)
  const [isPending, startTransition] = useTransition()

  function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value as WatchStatus
    setStatus(next)
    startTransition(async () => {
      await updateWatchStatus(showId, tmdbId, next)
    })
  }

  return (
    <select
      value={status}
      onChange={handleChange}
      disabled={isPending}
      className="rounded-md border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-neutral-100 disabled:opacity-50"
    >
      {STATUS_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}
