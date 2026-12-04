import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { hasAired, todayIn } from '@/lib/date/date'
import { reconcileWatchStatusAfterWatchChange } from './reconcile-watch-status'
import type { WatchStatus } from './types'
import { setWatchStatus } from './watch-status'

/** What a mark or unmark actually changed, so it can be undone exactly. */
export interface WatchChange {
  showId: string
  watched: boolean
  rows: { episodeId: string; watchedAt: string }[]
  /** The show's status before, when the change also moved it. */
  previousStatus: WatchStatus | null
}

// Ids travel in the URL of a delete; keep each request well under URL limits.
const DELETE_CHUNK = 100

async function insertWatched(
  supabase: SupabaseClient<Database>,
  rows: { episode_id: string; watched_at?: string }[],
): Promise<WatchChange['rows']> {
  if (rows.length === 0) return []

  const { data, error } = await supabase
    .from('watched_episodes')
    .upsert(rows, { onConflict: 'user_id,episode_id', ignoreDuplicates: true })
    .select('episode_id, watched_at')

  if (error) {
    throw new Error(`Failed to mark episodes watched: ${error.message}`)
  }
  return data.map((row) => ({ episodeId: row.episode_id, watchedAt: row.watched_at }))
}

async function deleteWatched(
  supabase: SupabaseClient<Database>,
  episodeIds: string[],
): Promise<WatchChange['rows']> {
  const removed: WatchChange['rows'] = []
  for (let start = 0; start < episodeIds.length; start += DELETE_CHUNK) {
    const { data, error } = await supabase
      .from('watched_episodes')
      .delete()
      .in('episode_id', episodeIds.slice(start, start + DELETE_CHUNK))
      .select('episode_id, watched_at')

    if (error) {
      throw new Error(`Failed to mark episodes unwatched: ${error.message}`)
    }
    removed.push(
      ...data.map((row) => ({ episodeId: row.episode_id, watchedAt: row.watched_at })),
    )
  }
  return removed
}

async function applyChange(
  supabase: SupabaseClient<Database>,
  showId: string,
  episodeIds: string[],
  watched: boolean,
): Promise<WatchChange> {
  const rows = watched
    ? await insertWatched(
        supabase,
        episodeIds.map((episodeId) => ({ episode_id: episodeId })),
      )
    : await deleteWatched(supabase, episodeIds)
  const previousStatus = await reconcileWatchStatusAfterWatchChange(supabase, showId)
  return { showId, watched, rows, previousStatus }
}

export async function toggleEpisodeWatched(
  supabase: SupabaseClient<Database>,
  episodeId: string,
  watched: boolean,
): Promise<WatchChange> {
  const { data: episode, error } = await supabase
    .from('episodes')
    .select('show_id')
    .eq('id', episodeId)
    .single()

  if (error || !episode) {
    throw new Error(`Failed to load episode: ${error?.message}`)
  }

  return applyChange(supabase, episode.show_id, [episodeId], watched)
}

/** Marking skips episodes that have not aired; unmarking clears the whole season. */
export async function markSeasonWatched(
  supabase: SupabaseClient<Database>,
  showId: string,
  seasonNumber: number,
  watched: boolean,
  today: string = todayIn('UTC'),
): Promise<WatchChange> {
  const { data: episodes, error } = await supabase
    .from('episodes')
    .select('id, air_date')
    .eq('show_id', showId)
    .eq('season_number', seasonNumber)

  if (error) {
    throw new Error(`Failed to load season episodes: ${error.message}`)
  }

  const episodeIds = (episodes ?? [])
    .filter((episode) => !watched || hasAired(episode.air_date, today))
    .map((episode) => episode.id)
  if (episodeIds.length === 0) return { showId, watched, rows: [], previousStatus: null }

  return applyChange(supabase, showId, episodeIds, watched)
}

export async function markEpisodesWatched(
  supabase: SupabaseClient<Database>,
  showId: string,
  episodeIds: string[],
): Promise<WatchChange> {
  if (episodeIds.length === 0) return { showId, watched: true, rows: [], previousStatus: null }

  return applyChange(supabase, showId, episodeIds, true)
}

export async function undoWatchChange(
  supabase: SupabaseClient<Database>,
  change: WatchChange,
): Promise<void> {
  if (change.watched) {
    await deleteWatched(
      supabase,
      change.rows.map((row) => row.episodeId),
    )
  } else {
    await insertWatched(
      supabase,
      change.rows.map((row) => ({ episode_id: row.episodeId, watched_at: row.watchedAt })),
    )
  }

  if (change.previousStatus) {
    await setWatchStatus(supabase, change.showId, change.previousStatus)
  }
}

export async function getLastWatchedAt(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from('watched_episodes')
    .select('watched_at, episodes!inner(show_id)')
    .eq('episodes.show_id', showId)
    .order('watched_at', { ascending: false })
    .limit(1)

  if (error) {
    throw new Error(`Failed to load last watched time: ${error.message}`)
  }

  return data?.[0]?.watched_at ?? null
}

export async function getWatchedEpisodeIds(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('watched_episodes')
    .select('episode_id, episodes!inner(show_id)')
    .eq('episodes.show_id', showId)

  if (error) {
    throw new Error(`Failed to load watched episodes: ${error.message}`)
  }

  return new Set((data ?? []).map((row) => row.episode_id))
}
