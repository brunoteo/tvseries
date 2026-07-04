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
    <div className="relative flex-1">
      <select
        value={status}
        onChange={handleChange}
        disabled={isPending}
        className="w-full appearance-none rounded-[13px] border border-[rgba(231,183,104,.35)] bg-[rgba(231,183,104,.14)] px-4 py-3 text-center text-sm font-semibold text-[#e7b768] outline-none transition-colors duration-150 hover:bg-[rgba(231,183,104,.2)] disabled:opacity-50"
      >
        {STATUS_OPTIONS.map((option) => (
          <option key={option.value} value={option.value} className="bg-[#191610] text-primary">
            ● {option.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xs text-gold">
        ▾
      </span>
    </div>
  )
}
