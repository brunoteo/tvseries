'use server'

import { revalidatePath } from 'next/cache'
import { addShow } from '@/lib/library/add-show'
import { createClient } from '@/lib/supabase/server'
import { getSeasonDetails, getShowDetails } from '@/lib/tmdb/client'
import { buildNewShowInput } from '@/lib/tmdb/to-new-show-input'

export async function addShowToLibrary(
  tmdbId: number,
): Promise<{ showId: string }> {
  const show = await getShowDetails(tmdbId)
  const seasons = await Promise.all(
    show.seasons.map((season) => getSeasonDetails(tmdbId, season.seasonNumber)),
  )

  const input = buildNewShowInput(show, seasons)

  const supabase = await createClient()
  const added = await addShow(supabase, input)

  revalidatePath('/search')

  return { showId: added.id }
}
