import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Progress } from './progress'
import type { Show, WatchStatus } from './types'

export type LibraryFilter = WatchStatus | 'favourite'

export interface ShowWithProgress {
  show: Show
  progress: Progress
}

export async function listShows(
  supabase: SupabaseClient<Database>,
  filter?: LibraryFilter,
): Promise<ShowWithProgress[]> {
  let query = supabase
    .from('shows')
    .select('*')
    .order('added_at', { ascending: false })

  if (filter === 'favourite') {
    query = query.eq('is_favourite', true)
  } else if (filter) {
    query = query.eq('watch_status', filter)
  }

  const { data: shows, error } = await query
  if (error) {
    throw new Error(`Failed to load shows: ${error.message}`)
  }
  if (!shows || shows.length === 0) return []

  const { data: progressRows, error: progressError } = await supabase
    .from('show_progress')
    .select('show_id, watched_episodes, total_episodes')
    .in(
      'show_id',
      shows.map((show) => show.id),
    )

  if (progressError) {
    throw new Error(`Failed to load progress: ${progressError.message}`)
  }

  const progressByShowId = new Map(
    (progressRows ?? []).map((row) => [
      row.show_id,
      { watched: row.watched_episodes ?? 0, total: row.total_episodes ?? 0 },
    ]),
  )

  return shows.map((show) => ({
    show,
    progress: progressByShowId.get(show.id) ?? { watched: 0, total: 0 },
  }))
}
