import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Episode, Show } from './types'

export interface RecentlyAiredItem {
  show: Show
  episode: Episode
}

const DEFAULT_WINDOW_DAYS = 14

function isoDateDaysAgo(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString().slice(0, 10)
}

export async function getRecentlyAired(
  supabase: SupabaseClient<Database>,
  windowDays: number = DEFAULT_WINDOW_DAYS,
): Promise<RecentlyAiredItem[]> {
  const today = isoDateDaysAgo(0)
  const since = isoDateDaysAgo(windowDays)

  const [
    { data: episodes, error },
    { data: shows, error: showsError },
  ] = await Promise.all([
    supabase
      .from('episodes')
      .select('*')
      .gte('air_date', since)
      .lte('air_date', today)
      .order('air_date', { ascending: false }),
    supabase.from('shows').select('*'),
  ])

  if (error) {
    throw new Error(`Failed to load recently aired episodes: ${error.message}`)
  }
  if (!episodes || episodes.length === 0) return []

  if (showsError) {
    throw new Error(
      `Failed to load shows for recently aired episodes: ${showsError.message}`,
    )
  }

  const showById = new Map((shows ?? []).map((show) => [show.id, show]))

  return episodes.flatMap((episode) => {
    const show = showById.get(episode.show_id)
    return show ? [{ show, episode }] : []
  })
}
