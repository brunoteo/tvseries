import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { WatchStatus } from './types'

export interface LibraryStats {
  totalShows: number
  totalWatchedEpisodes: number
  totalWatchMinutes: number
  statusBreakdown: Record<WatchStatus, number>
  genreBreakdown: { genre: string; count: number }[]
  monthlyActivity: { month: string; count: number }[]
}

interface RawLibraryStats {
  total_shows: number
  total_watched_episodes: number
  total_watch_minutes: number
  status_breakdown: Record<WatchStatus, number>
  genre_breakdown: { genre: string; count: number }[]
  monthly_activity: { month: string; count: number }[]
}

export async function getLibraryStats(
  supabase: SupabaseClient<Database>,
): Promise<LibraryStats> {
  const { data, error } = await supabase.rpc('get_library_stats')

  if (error || !data) {
    throw new Error(`Failed to load library stats: ${error?.message}`)
  }

  const raw = data as unknown as RawLibraryStats

  return {
    totalShows: raw.total_shows,
    totalWatchedEpisodes: raw.total_watched_episodes,
    totalWatchMinutes: raw.total_watch_minutes,
    statusBreakdown: raw.status_breakdown,
    genreBreakdown: raw.genre_breakdown,
    monthlyActivity: raw.monthly_activity,
  }
}
