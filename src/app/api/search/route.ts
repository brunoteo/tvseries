import { NextResponse, type NextRequest } from 'next/server'
import { withLibraryFlag } from '@/lib/library/search-results'
import { createClient } from '@/lib/supabase/server'
import { searchShows } from '@/lib/tmdb/client'

export async function GET(request: NextRequest): Promise<NextResponse> {
  const query = request.nextUrl.searchParams.get('q')?.trim() ?? ''
  if (!query) {
    return NextResponse.json({ results: [] })
  }

  try {
    const [results, supabase] = await Promise.all([searchShows(query), createClient()])
    return NextResponse.json({ results: await withLibraryFlag(supabase, results) })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Search failed' }, { status: 502 })
  }
}
