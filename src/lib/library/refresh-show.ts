import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { reconcileWatchStatusAfterRefresh } from './reconcile-watch-status'
import type { NewShowInput, Show } from './types'

export async function refreshShow(
  supabase: SupabaseClient<Database>,
  showId: string,
  input: NewShowInput,
): Promise<Show> {
  const { error: rpcError } = await supabase.rpc('refresh_show_with_episodes', {
    p_show_id: showId,
    p_name: input.name,
    // generated Args type doesn't reflect that these Postgres params accept null
    p_overview: input.overview as string,
    p_poster_path: input.posterPath as string,
    p_backdrop_path: input.backdropPath as string,
    p_status: input.status as string,
    p_first_air_date: input.firstAirDate as string,
    p_genres: input.genres,
    p_vote_average: (input.voteAverage ?? null) as number,
    p_vote_count: (input.voteCount ?? null) as number,
    p_episodes: input.episodes.map((episode) => ({
      tmdb_episode_id: episode.tmdbEpisodeId,
      season_number: episode.seasonNumber,
      episode_number: episode.episodeNumber,
      name: episode.name,
      overview: episode.overview,
      air_date: episode.airDate,
      still_path: episode.stillPath,
      runtime: episode.runtime,
      vote_average: episode.voteAverage ?? null,
      vote_count: episode.voteCount ?? null,
    })),
  })

  if (rpcError) {
    throw new Error(`Failed to refresh show: ${rpcError.message}`)
  }

  await reconcileWatchStatusAfterRefresh(supabase, showId)

  const { data: show, error: fetchError } = await supabase
    .from('shows')
    .select('*')
    .eq('id', showId)
    .single()

  if (fetchError || !show) {
    throw new Error(`Failed to load refreshed show: ${fetchError?.message}`)
  }

  return show
}
