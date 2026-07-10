import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { NewShowInput, Show } from './types'

/**
 * Snapshots a show and its full episode list into the library in one
 * database transaction (via the add_show_with_episodes Postgres function),
 * so a mid-insert failure never leaves an orphan show row.
 */
export async function addShow(
  supabase: SupabaseClient<Database>,
  input: NewShowInput,
): Promise<Show> {
  const { data: showId, error: rpcError } = await supabase.rpc(
    'add_show_with_episodes',
    {
      p_tmdb_id: input.tmdbId,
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
    },
  )

  if (rpcError || !showId) {
    throw new Error(`Failed to add show: ${rpcError?.message}`)
  }

  const { data: show, error: fetchError } = await supabase
    .from('shows')
    .select('*')
    .eq('id', showId)
    .single()

  if (fetchError || !show) {
    throw new Error(`Failed to load newly added show: ${fetchError?.message}`)
  }

  return show
}
