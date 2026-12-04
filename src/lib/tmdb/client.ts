import type {
  TmdbEpisode,
  TmdbSearchResult,
  TmdbSeasonDetails,
  TmdbSeasonSummary,
  TmdbShowDetails,
} from './types'

const TMDB_API_BASE_URL = 'https://api.themoviedb.org/3'

interface RawSearchResponse {
  results: {
    id: number
    name: string
    overview: string | null
    poster_path: string | null
    first_air_date: string | null
  }[]
}

interface RawShowDetailsResponse {
  id: number
  name: string
  overview: string | null
  poster_path: string | null
  backdrop_path: string | null
  status: string | null
  first_air_date: string | null
  genres: { id: number; name: string }[]
  seasons: { season_number: number; episode_count: number }[]
  vote_average: number
  vote_count: number
}

interface RawSeasonDetailsResponse {
  season_number: number
  episodes: {
    id: number
    season_number: number
    episode_number: number
    name: string | null
    overview: string | null
    air_date: string | null
    still_path: string | null
    runtime: number | null
    vote_average: number
    vote_count: number
  }[]
}

function orNull(value: string | null): string | null {
  return value?.trim() ? value : null
}

function requireApiKey(): string {
  const key = process.env.TMDB_API_KEY
  if (!key) {
    throw new Error('Missing required env var: TMDB_API_KEY')
  }
  return key
}

class TmdbError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export function isTmdbNotFound(error: unknown): boolean {
  return error instanceof TmdbError && error.status === 404
}

async function tmdbFetch<T>(
  path: string,
  params: Record<string, string> = {},
  init?: RequestInit,
): Promise<T> {
  const url = new URL(`${TMDB_API_BASE_URL}${path}`)
  url.searchParams.set('api_key', requireApiKey())
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value)
  }

  const res = await (init ? fetch(url, init) : fetch(url))
  if (!res.ok) {
    throw new TmdbError(
      res.status,
      `TMDB request failed: ${res.status} ${res.statusText} (${path})`,
    )
  }
  return res.json() as Promise<T>
}

function toSearchResults(data: RawSearchResponse): TmdbSearchResult[] {
  return data.results.map((result) => ({
    id: result.id,
    name: result.name,
    overview: result.overview,
    posterPath: result.poster_path,
    firstAirDate: orNull(result.first_air_date),
  }))
}

export async function searchShows(query: string): Promise<TmdbSearchResult[]> {
  return toSearchResults(await tmdbFetch<RawSearchResponse>('/search/tv', { query }))
}

const TRENDING_REVALIDATE_SECONDS = 6 * 60 * 60

export async function getTrendingShows(): Promise<TmdbSearchResult[]> {
  return toSearchResults(
    await tmdbFetch<RawSearchResponse>('/trending/tv/week', {}, {
      next: { revalidate: TRENDING_REVALIDATE_SECONDS },
    }),
  )
}

/** Server actions pass ids straight from the request: types don't hold at runtime. */
function assertPathNumber(value: number, min: number): void {
  if (!Number.isSafeInteger(value) || value < min) throw new Error('Invalid TMDB id')
}

export async function getShowDetails(tmdbId: number): Promise<TmdbShowDetails> {
  assertPathNumber(tmdbId, 1)
  const data = await tmdbFetch<RawShowDetailsResponse>(`/tv/${tmdbId}`)
  return {
    id: data.id,
    name: data.name,
    overview: data.overview,
    posterPath: data.poster_path,
    backdropPath: data.backdrop_path,
    status: data.status,
    firstAirDate: orNull(data.first_air_date),
    genres: data.genres.map((genre) => genre.name),
    seasons: data.seasons.map(
      (season): TmdbSeasonSummary => ({
        seasonNumber: season.season_number,
        episodeCount: season.episode_count,
      }),
    ),
    voteAverage: data.vote_average ?? null,
    voteCount: data.vote_count ?? null,
  }
}

export async function getSeasonDetails(
  tmdbId: number,
  seasonNumber: number,
): Promise<TmdbSeasonDetails> {
  assertPathNumber(tmdbId, 1)
  assertPathNumber(seasonNumber, 0)
  const data = await tmdbFetch<RawSeasonDetailsResponse>(
    `/tv/${tmdbId}/season/${seasonNumber}`,
  )
  return {
    seasonNumber: data.season_number,
    episodes: data.episodes.map(
      (episode): TmdbEpisode => ({
        id: episode.id,
        seasonNumber: episode.season_number,
        episodeNumber: episode.episode_number,
        name: episode.name,
        overview: episode.overview,
        airDate: orNull(episode.air_date),
        stillPath: episode.still_path,
        runtime: episode.runtime,
        voteAverage: episode.vote_average ?? null,
        voteCount: episode.vote_count ?? null,
      }),
    ),
  }
}
