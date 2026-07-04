import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { getNextUnseenEpisode } from './next-unseen'
import type { Episode, Show } from './types'
import { getLastWatchedAt } from './watched-episodes'

export interface ContinueWatchingItem {
  show: Show
  nextEpisode: Episode
}

export async function getContinueWatching(
  supabase: SupabaseClient<Database>,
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
      const [nextEpisode, lastWatchedAt] = await Promise.all([
        getNextUnseenEpisode(supabase, show.id),
        getLastWatchedAt(supabase, show.id),
      ])
      return nextEpisode ? { show, nextEpisode, lastWatchedAt } : null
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

  return found.map(({ show, nextEpisode }) => ({ show, nextEpisode }))
}
