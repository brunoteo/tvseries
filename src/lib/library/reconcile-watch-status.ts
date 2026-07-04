import type { Progress } from './progress'
import type { WatchStatus } from './types'

const TERMINAL_TMDB_STATUSES = new Set(['Ended', 'Canceled'])

function isTerminal(tmdbStatus: string | null): boolean {
  return tmdbStatus !== null && TERMINAL_TMDB_STATUSES.has(tmdbStatus)
}

function isAllWatched(progress: Progress): boolean {
  return progress.total > 0 && progress.watched === progress.total
}

export function reconcileAfterWatchChange(
  current: WatchStatus,
  tmdbStatus: string | null,
  progress: Progress,
): WatchStatus | null {
  if (current === 'dropped') return null

  if (isAllWatched(progress) && isTerminal(tmdbStatus)) {
    return current === 'completed' ? null : 'completed'
  }
  if (current === 'completed') return 'watching'
  if (current === 'plan_to_watch' && progress.watched > 0) return 'watching'
  return null
}

export function reconcileAfterRefresh(
  current: WatchStatus,
  tmdbStatus: string | null,
  progress: Progress,
): WatchStatus | null {
  if (current === 'dropped') return null

  if (isAllWatched(progress) && isTerminal(tmdbStatus)) {
    return current === 'completed' ? null : 'completed'
  }
  if (current === 'completed') return 'plan_to_watch'
  return null
}
