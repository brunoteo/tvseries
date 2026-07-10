export interface TmdbSearchResult {
  id: number
  name: string
  overview: string | null
  posterPath: string | null
  firstAirDate: string | null
}

export interface TmdbSeasonSummary {
  seasonNumber: number
  episodeCount: number
}

export interface TmdbShowDetails {
  id: number
  name: string
  overview: string | null
  posterPath: string | null
  backdropPath: string | null
  status: string | null
  firstAirDate: string | null
  genres: string[]
  seasons: TmdbSeasonSummary[]
  voteAverage: number | null
  voteCount: number | null
}

export interface TmdbEpisode {
  id: number
  seasonNumber: number
  episodeNumber: number
  name: string | null
  overview: string | null
  airDate: string | null
  stillPath: string | null
  runtime: number | null
  voteAverage: number | null
  voteCount: number | null
}

export interface TmdbSeasonDetails {
  seasonNumber: number
  episodes: TmdbEpisode[]
}
