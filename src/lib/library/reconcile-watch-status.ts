import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Progress } from './progress'
import { getProgress } from './progress'
import type { WatchStatus } from './types'
import { setWatchStatus } from './watch-status'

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
  if (current === 'completed' && !isAllWatched(progress)) return 'watching'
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
  if (current === 'completed' && !isAllWatched(progress)) return 'plan_to_watch'
  return null
}

export interface ShowState {
  watchStatus: WatchStatus
  tmdbStatus: string | null
}

export async function loadShowState(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<ShowState> {
  const { data, error } = await supabase
    .from('shows')
    .select('watch_status, status')
    .eq('id', showId)
    .single()

  if (error || !data) {
    throw new Error(`Failed to load show for reconciliation: ${error?.message}`)
  }

  return { watchStatus: data.watch_status, tmdbStatus: data.status }
}

/**
 * Returns the status the show had before, when this call changed it; null otherwise.
 * `state` may be read before the watch change: a watch change does not touch it.
 */
export async function reconcileWatchStatusAfterWatchChange(
  supabase: SupabaseClient<Database>,
  showId: string,
  state?: ShowState,
): Promise<WatchStatus | null> {
  const { watchStatus, tmdbStatus } = state ?? (await loadShowState(supabase, showId))
  const progress = await getProgress(supabase, showId)
  const next = reconcileAfterWatchChange(watchStatus, tmdbStatus, progress)
  if (!next) return null
  await setWatchStatus(supabase, showId, next)
  return watchStatus
}

export async function reconcileWatchStatusAfterRefresh(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<void> {
  const { watchStatus, tmdbStatus } = await loadShowState(supabase, showId)
  const progress = await getProgress(supabase, showId)
  const next = reconcileAfterRefresh(watchStatus, tmdbStatus, progress)
  if (next) {
    await setWatchStatus(supabase, showId, next)
  }
}
