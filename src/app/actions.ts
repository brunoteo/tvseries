'use server'

import type { SupabaseClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import type { ActionResult } from './action-result'
import { getToday } from '@/lib/date/server'
import { addShow } from '@/lib/library/add-show'
import { setFavourite } from '@/lib/library/favourite'
import { listShowRefreshRefs } from '@/lib/library/list-show-refresh-refs'
import { refreshShow } from '@/lib/library/refresh-show'
import { removeShow } from '@/lib/library/remove-show'
import type { ShowRefreshRef, WatchStatus } from '@/lib/library/types'
import { setWatchStatus } from '@/lib/library/watch-status'
import {
  markEpisodesWatched,
  markSeasonWatched,
  toggleEpisodeWatched,
  undoWatchChange,
  type WatchChange,
} from '@/lib/library/watched-episodes'
import type { Database } from '@/lib/supabase/database.types'
import { createClient } from '@/lib/supabase/server'
import { getSeasonDetails, getShowDetails } from '@/lib/tmdb/client'
import { buildNewShowInput } from '@/lib/tmdb/to-new-show-input'

/** Every screen shows library data, so any change refreshes all of them. */
async function change<T>(
  run: (supabase: SupabaseClient<Database>) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const data = await run(await createClient())
    revalidatePath('/', 'layout')
    return { ok: true, data }
  } catch (error) {
    console.error(error)
    return { ok: false }
  }
}

async function requireUser(supabase: SupabaseClient<Database>): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
}

/** TMDB is not behind row-level security, and /login accepts action calls without a session. */
async function fetchShowInput(supabase: SupabaseClient<Database>, tmdbId: number) {
  await requireUser(supabase)
  const show = await getShowDetails(tmdbId)
  const seasons = await Promise.all(
    show.seasons.map((season) => getSeasonDetails(tmdbId, season.seasonNumber)),
  )
  return buildNewShowInput(show, seasons)
}

export async function setEpisodeWatched(
  episodeId: string,
  watched: boolean,
): Promise<ActionResult<WatchChange>> {
  return change((supabase) => toggleEpisodeWatched(supabase, episodeId, watched))
}

export async function setSeasonWatched(
  showId: string,
  seasonNumber: number,
  watched: boolean,
): Promise<ActionResult<WatchChange>> {
  const today = await getToday()
  return change((supabase) => markSeasonWatched(supabase, showId, seasonNumber, watched, today))
}

export async function setEpisodesWatched(
  showId: string,
  episodeIds: string[],
): Promise<ActionResult<WatchChange>> {
  return change((supabase) => markEpisodesWatched(supabase, showId, episodeIds))
}

export async function undoWatch(watchChange: WatchChange): Promise<ActionResult<void>> {
  return change((supabase) => undoWatchChange(supabase, watchChange))
}

export async function updateStatus(
  showId: string,
  status: WatchStatus,
): Promise<ActionResult<void>> {
  return change((supabase) => setWatchStatus(supabase, showId, status))
}

export async function updateFavourite(
  showId: string,
  isFavourite: boolean,
): Promise<ActionResult<void>> {
  return change((supabase) => setFavourite(supabase, showId, isFavourite))
}

export async function removeFromLibrary(showId: string): Promise<ActionResult<void>> {
  return change((supabase) => removeShow(supabase, showId))
}

export async function addToLibrary(tmdbId: number): Promise<ActionResult<void>> {
  return change(async (supabase) => {
    await addShow(supabase, await fetchShowInput(supabase, tmdbId))
  })
}

/** Throws on failure: the refresh-all run reports each show's error. */
export async function refreshShowFromTmdb(showId: string, tmdbId: number): Promise<void> {
  const supabase = await createClient()
  const input = await fetchShowInput(supabase, tmdbId)
  await refreshShow(supabase, showId, input)
  revalidatePath(`/show/${tmdbId}`)
}

export async function getShowRefreshList(): Promise<ShowRefreshRef[]> {
  return listShowRefreshRefs(await createClient())
}

export async function revalidateLibraryViews(): Promise<void> {
  revalidatePath('/', 'layout')
}
