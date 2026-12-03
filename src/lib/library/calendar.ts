import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Episode, Show } from './types'

export interface CalendarItem {
  show: Show
  episode: Episode
  watched: boolean
}

/** Episodes of every non-dropped show airing between two days, both included. */
export async function getCalendar(
  supabase: SupabaseClient<Database>,
  { from, to }: { from: string; to: string },
): Promise<CalendarItem[]> {
  const [
    { data: episodes, error },
    { data: shows, error: showsError },
  ] = await Promise.all([
    supabase
      .from('episodes')
      .select('*, watched_episodes(episode_id)')
      .gte('air_date', from)
      .lte('air_date', to)
      .order('air_date', { ascending: true })
      .order('season_number', { ascending: true })
      .order('episode_number', { ascending: true }),
    supabase.from('shows').select('*').neq('watch_status', 'dropped'),
  ])

  if (error) {
    throw new Error(`Failed to load calendar episodes: ${error.message}`)
  }
  if (showsError) {
    throw new Error(`Failed to load calendar shows: ${showsError.message}`)
  }

  const showById = new Map((shows ?? []).map((show) => [show.id, show]))

  return (episodes ?? []).flatMap(({ watched_episodes, ...episode }) => {
    const show = showById.get(episode.show_id)
    return show ? [{ show, episode, watched: watched_episodes.length > 0 }] : []
  })
}
