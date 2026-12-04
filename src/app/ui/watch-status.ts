import type { WatchStatus } from '@/lib/library/types'

export const WATCH_STATUS_OPTIONS: { value: WatchStatus; label: string }[] = [
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan to watch' },
  { value: 'completed', label: 'Completed' },
  { value: 'dropped', label: 'Dropped' },
]
