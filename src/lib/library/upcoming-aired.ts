import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Episode, Show } from './types'

export interface UpcomingAiredItem {
  show: Show
  episode: Episode
}

const DEFAULT_WINDOW_DAYS = 14

function isoDateDaysFromNow(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

export async function getUpcomingAired(
  supabase: SupabaseClient<Database>,
  windowDays: number = DEFAULT_WINDOW_DAYS,
): Promise<UpcomingAiredItem[]> {
  const tomorrow = isoDateDaysFromNow(1)
  const until = isoDateDaysFromNow(windowDays)

  const [
    { data: episodes, error },
    { data: shows, error: showsError },
  ] = await Promise.all([
    supabase
      .from('episodes')
      .select('*')
      .gte('air_date', tomorrow)
      .lte('air_date', until)
      .order('air_date', { ascending: true }),
    supabase.from('shows').select('*').neq('watch_status', 'dropped'),
  ])

  if (error) {
    throw new Error(`Failed to load upcoming episodes: ${error.message}`)
  }
  if (!episodes || episodes.length === 0) return []

  if (showsError) {
    throw new Error(
      `Failed to load shows for upcoming episodes: ${showsError.message}`,
    )
  }

  const showById = new Map((shows ?? []).map((show) => [show.id, show]))

  return episodes.flatMap((episode) => {
    const show = showById.get(episode.show_id)
    return show ? [{ show, episode }] : []
  })
}
