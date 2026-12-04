import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { TmdbSearchResult } from '@/lib/tmdb/types'

export interface SearchResultItem {
  tmdbId: number
  name: string
  overview: string | null
  posterPath: string | null
  firstAirDate: string | null
  inLibrary: boolean
}

export async function withLibraryFlag(
  supabase: SupabaseClient<Database>,
  results: TmdbSearchResult[],
): Promise<SearchResultItem[]> {
  if (results.length === 0) return []

  const { data, error } = await supabase
    .from('shows')
    .select('tmdb_id')
    .in(
      'tmdb_id',
      results.map((result) => result.id),
    )

  if (error) {
    throw new Error(`Failed to check the library: ${error.message}`)
  }

  const inLibrary = new Set(data.map((show) => show.tmdb_id))

  return results.map((result) => ({
    tmdbId: result.id,
    name: result.name,
    overview: result.overview,
    posterPath: result.posterPath,
    firstAirDate: result.firstAirDate,
    inLibrary: inLibrary.has(result.id),
  }))
}
