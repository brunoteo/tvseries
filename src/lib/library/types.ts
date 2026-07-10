import type { Database } from '@/lib/supabase/database.types'

export type WatchStatus = Database['public']['Enums']['watch_status']

export type Show = Database['public']['Tables']['shows']['Row']
export type Episode = Database['public']['Tables']['episodes']['Row']
export type WatchedEpisode =
  Database['public']['Tables']['watched_episodes']['Row']

export interface ShowRefreshRef {
  id: string
  tmdbId: number
  name: string
}

export interface NewEpisodeInput {
  tmdbEpisodeId: number
  seasonNumber: number
  episodeNumber: number
  name: string | null
  overview: string | null
  airDate: string | null
  stillPath: string | null
  runtime: number | null
  voteAverage?: number | null
  voteCount?: number | null
}

export interface NewShowInput {
  tmdbId: number
  name: string
  overview: string | null
  posterPath: string | null
  backdropPath: string | null
  status: string | null
  firstAirDate: string | null
  genres: string[]
  voteAverage?: number | null
  voteCount?: number | null
  episodes: NewEpisodeInput[]
}
