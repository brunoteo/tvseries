import type { NewEpisodeInput, NewShowInput } from '@/lib/library/types'
import type { TmdbSeasonDetails, TmdbShowDetails } from './types'

export function buildNewShowInput(
  show: TmdbShowDetails,
  seasons: TmdbSeasonDetails[],
): NewShowInput {
  const episodes: NewEpisodeInput[] = seasons.flatMap((season) =>
    season.episodes.map(
      (episode): NewEpisodeInput => ({
        tmdbEpisodeId: episode.id,
        seasonNumber: episode.seasonNumber,
        episodeNumber: episode.episodeNumber,
        name: episode.name,
        overview: episode.overview,
        airDate: episode.airDate,
        stillPath: episode.stillPath,
        runtime: episode.runtime,
        voteAverage: episode.voteAverage,
        voteCount: episode.voteCount,
      }),
    ),
  )

  return {
    tmdbId: show.id,
    name: show.name,
    overview: show.overview,
    posterPath: show.posterPath,
    backdropPath: show.backdropPath,
    status: show.status,
    firstAirDate: show.firstAirDate,
    genres: show.genres,
    voteAverage: show.voteAverage,
    voteCount: show.voteCount,
    episodes,
  }
}
