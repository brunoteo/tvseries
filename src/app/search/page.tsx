import { SearchScreen } from './search-screen'
import { withLibraryFlag } from '@/lib/library/search-results'
import { createClient } from '@/lib/supabase/server'
import { getTrendingShows } from '@/lib/tmdb/client'

async function loadTrending() {
  try {
    const [trending, supabase] = await Promise.all([getTrendingShows(), createClient()])
    return await withLibraryFlag(supabase, trending)
  } catch (error) {
    // Search still works without suggestions.
    console.error(error)
    return []
  }
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const { q } = await searchParams

  return (
    <main className="page flex flex-col gap-5">
      <h1 className="font-serif text-4xl">Search</h1>
      <SearchScreen initialQuery={typeof q === 'string' ? q : ''} trending={await loadTrending()} />
    </main>
  )
}
