import type { WatchStatus } from '@/lib/library/types'

export const WATCH_STATUS_OPTIONS: { value: WatchStatus; label: string }[] = [
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan to watch' },
  { value: 'completed', label: 'Completed' },
  { value: 'dropped', label: 'Dropped' },
]

export const WATCH_STATUS_LABEL = Object.fromEntries(
  WATCH_STATUS_OPTIONS.map(({ value, label }) => [value, label]),
) as Record<WatchStatus, string>

/** Solid fills, so the chip reads on any poster. */
const CHIP_CLASS: Record<WatchStatus, string> = {
  watching: 'bg-gold text-ink',
  plan_to_watch: 'bg-canvas/90 text-primary',
  completed: 'bg-primary text-ink',
  dropped: 'bg-canvas/90 text-muted',
}

export function statusChipClass(status: WatchStatus): string {
  return CHIP_CLASS[status]
}
