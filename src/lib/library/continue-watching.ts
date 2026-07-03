import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { getNextUnseenEpisode } from './next-unseen'
import type { Episode, Show } from './types'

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
      const nextEpisode = await getNextUnseenEpisode(supabase, show.id)
      return nextEpisode ? { show, nextEpisode } : null
    }),
  )

  return items.filter((item): item is ContinueWatchingItem => item !== null)
}
