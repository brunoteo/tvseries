import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { todayIn } from '@/lib/date/date'
import { getNextUnseenEpisode } from './next-unseen'
import type { Episode, Show } from './types'
import { getLastWatchedAt } from './watched-episodes'

export interface ContinueWatchingItem {
  show: Show
  nextEpisode: Episode
  /** Aired episodes left to watch, the next one included. */
  remaining: number
}

async function countRemaining(
  supabase: SupabaseClient<Database>,
  showId: string,
  today: string,
): Promise<number> {
  const { count, error } = await supabase
    .from('episodes')
    .select('id, watched_episodes!left(episode_id)', { count: 'exact', head: true })
    .eq('show_id', showId)
    .neq('season_number', 0)
    .lte('air_date', today)
    .is('watched_episodes', null)

  if (error) {
    throw new Error(`Failed to count remaining episodes: ${error.message}`)
  }
  return count ?? 0
}

export async function getContinueWatching(
  supabase: SupabaseClient<Database>,
  today: string = todayIn('UTC'),
): Promise<ContinueWatchingItem[]> {
  const { data: shows, error } = await supabase
    .from('shows')
    .select('*')
    .eq('watch_status', 'watching')
    .order('added_at', { ascending: true })

  if (error) {
    throw new Error(`Failed to load watching shows: ${error.message}`)
  }
  if (!shows || shows.length === 0) return []

  const items = await Promise.all(
    shows.map(async (show) => {
      const [nextEpisode, lastWatchedAt, remaining] = await Promise.all([
        getNextUnseenEpisode(supabase, show.id, today),
        getLastWatchedAt(supabase, show.id),
        countRemaining(supabase, show.id, today),
      ])
      return nextEpisode ? { show, nextEpisode, remaining, lastWatchedAt } : null
    }),
  )

  const found = items.filter(
    (item): item is ContinueWatchingItem & { lastWatchedAt: string | null } =>
      item !== null,
  )

  found.sort((a, b) => {
    if (a.lastWatchedAt === b.lastWatchedAt) return 0
    if (a.lastWatchedAt === null) return 1
    if (b.lastWatchedAt === null) return -1
    return b.lastWatchedAt.localeCompare(a.lastWatchedAt)
  })

  return found.map(({ show, nextEpisode, remaining }) => ({ show, nextEpisode, remaining }))
}
