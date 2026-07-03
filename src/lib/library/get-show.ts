import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Episode, Show } from './types'

export interface ShowWithEpisodes {
  show: Show
  episodes: Episode[]
}

export async function getShowByTmdbId(
  supabase: SupabaseClient<Database>,
  tmdbId: number,
): Promise<ShowWithEpisodes | null> {
  const { data: show, error: showError } = await supabase
    .from('shows')
    .select('*')
    .eq('tmdb_id', tmdbId)
    .maybeSingle()

  if (showError) {
    throw new Error(`Failed to load show: ${showError.message}`)
  }
  if (!show) return null

  const { data: episodes, error: episodesError } = await supabase
    .from('episodes')
    .select('*')
    .eq('show_id', show.id)
    .order('season_number', { ascending: true })
    .order('episode_number', { ascending: true })

  if (episodesError) {
    throw new Error(`Failed to load episodes: ${episodesError.message}`)
  }

  return { show, episodes: episodes ?? [] }
}
