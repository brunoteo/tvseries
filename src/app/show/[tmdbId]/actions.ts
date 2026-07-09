'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { setFavourite } from '@/lib/library/favourite'
import { refreshShow } from '@/lib/library/refresh-show'
import { removeShow } from '@/lib/library/remove-show'
import type { WatchStatus } from '@/lib/library/types'
import { setWatchStatus } from '@/lib/library/watch-status'
import {
  markEpisodesWatched,
  markSeasonWatched,
  toggleEpisodeWatched,
} from '@/lib/library/watched-episodes'
import { createClient } from '@/lib/supabase/server'
import { getSeasonDetails, getShowDetails } from '@/lib/tmdb/client'
import { buildNewShowInput } from '@/lib/tmdb/to-new-show-input'

export async function updateWatchStatus(
  showId: string,
  tmdbId: number,
  status: WatchStatus,
): Promise<void> {
  const supabase = await createClient()
  await setWatchStatus(supabase, showId, status)
  revalidatePath(`/show/${tmdbId}`)
}

export async function toggleWatched(
  tmdbId: number,
  episodeId: string,
  watched: boolean,
): Promise<void> {
  const supabase = await createClient()
  await toggleEpisodeWatched(supabase, episodeId, watched)
  revalidatePath(`/show/${tmdbId}`)
}

export async function toggleSeasonWatched(
  tmdbId: number,
  showId: string,
  seasonNumber: number,
  watched: boolean,
): Promise<void> {
  const supabase = await createClient()
  await markSeasonWatched(supabase, showId, seasonNumber, watched)
  revalidatePath(`/show/${tmdbId}`)
}

export async function markEpisodesWatchedBulk(
  tmdbId: number,
  showId: string,
  episodeIds: string[],
): Promise<void> {
  const supabase = await createClient()
  await markEpisodesWatched(supabase, showId, episodeIds)
  revalidatePath(`/show/${tmdbId}`)
}

export async function refreshShowFromTmdb(
  showId: string,
  tmdbId: number,
): Promise<void> {
  const show = await getShowDetails(tmdbId)
  const seasons = await Promise.all(
    show.seasons.map((season) => getSeasonDetails(tmdbId, season.seasonNumber)),
  )
  const input = buildNewShowInput(show, seasons)

  const supabase = await createClient()
  await refreshShow(supabase, showId, input)

  revalidatePath(`/show/${tmdbId}`)
}

export async function removeShowFromLibrary(showId: string): Promise<void> {
  const supabase = await createClient()
  await removeShow(supabase, showId)
  revalidatePath('/library')
  redirect('/library')
}

export async function toggleFavourite(
  showId: string,
  tmdbId: number,
  isFavourite: boolean,
): Promise<void> {
  const supabase = await createClient()
  await setFavourite(supabase, showId, isFavourite)
  revalidatePath(`/show/${tmdbId}`)
}
