import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { searchShows } from '@/lib/tmdb/client'

export interface SearchResultItem {
  tmdbId: number
  name: string
  overview: string | null
  posterPath: string | null
  firstAirDate: string | null
  inLibrary: boolean
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const query = request.nextUrl.searchParams.get('q')?.trim() ?? ''
  if (!query) {
    return NextResponse.json({ results: [] })
  }

  const [results, supabase] = await Promise.all([
    searchShows(query),
    createClient(),
  ])

  const tmdbIds = results.map((result) => result.id)
  const { data: existing, error } = await supabase
    .from('shows')
    .select('tmdb_id')
    .in('tmdb_id', tmdbIds.length > 0 ? tmdbIds : [-1])

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const inLibraryIds = new Set(existing.map((show) => show.tmdb_id))

  const items: SearchResultItem[] = results.map((result) => ({
    tmdbId: result.id,
    name: result.name,
    overview: result.overview,
    posterPath: result.posterPath,
    firstAirDate: result.firstAirDate,
    inLibrary: inLibraryIds.has(result.id),
  }))

  return NextResponse.json({ results: items })
}
