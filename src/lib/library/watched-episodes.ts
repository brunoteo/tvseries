import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { reconcileWatchStatusAfterWatchChange } from './reconcile-watch-status'

export async function toggleEpisodeWatched(
  supabase: SupabaseClient<Database>,
  episodeId: string,
  watched: boolean,
): Promise<void> {
  const { data: episode, error: episodeError } = await supabase
    .from('episodes')
    .select('show_id')
    .eq('id', episodeId)
    .single()

  if (episodeError || !episode) {
    throw new Error(`Failed to load episode: ${episodeError?.message}`)
  }

  if (watched) {
    const { error } = await supabase.from('watched_episodes').upsert(
      { episode_id: episodeId },
      { onConflict: 'user_id,episode_id', ignoreDuplicates: true },
    )
    if (error) {
      throw new Error(`Failed to mark episode watched: ${error.message}`)
    }
  } else {
    const { error } = await supabase
      .from('watched_episodes')
      .delete()
      .eq('episode_id', episodeId)

    if (error) {
      throw new Error(`Failed to mark episode unwatched: ${error.message}`)
    }
  }

  await reconcileWatchStatusAfterWatchChange(supabase, episode.show_id)
}

export async function markSeasonWatched(
  supabase: SupabaseClient<Database>,
  showId: string,
  seasonNumber: number,
  watched: boolean,
): Promise<void> {
  const { data: episodes, error: episodesError } = await supabase
    .from('episodes')
    .select('id')
    .eq('show_id', showId)
    .eq('season_number', seasonNumber)

  if (episodesError) {
    throw new Error(`Failed to load season episodes: ${episodesError.message}`)
  }

  const episodeIds = (episodes ?? []).map((episode) => episode.id)
  if (episodeIds.length === 0) return

  if (watched) {
    const { error } = await supabase.from('watched_episodes').upsert(
      episodeIds.map((episodeId) => ({ episode_id: episodeId })),
      { onConflict: 'user_id,episode_id', ignoreDuplicates: true },
    )
    if (error) {
      throw new Error(`Failed to mark season watched: ${error.message}`)
    }
  } else {
    const { error } = await supabase
      .from('watched_episodes')
      .delete()
      .in('episode_id', episodeIds)

    if (error) {
      throw new Error(`Failed to mark season unwatched: ${error.message}`)
    }
  }

  await reconcileWatchStatusAfterWatchChange(supabase, showId)
}

export async function markEpisodesWatched(
  supabase: SupabaseClient<Database>,
  showId: string,
  episodeIds: string[],
): Promise<void> {
  if (episodeIds.length === 0) return

  const { error } = await supabase.from('watched_episodes').upsert(
    episodeIds.map((episodeId) => ({ episode_id: episodeId })),
    { onConflict: 'user_id,episode_id', ignoreDuplicates: true },
  )
  if (error) {
    throw new Error(`Failed to mark episodes watched: ${error.message}`)
  }

  await reconcileWatchStatusAfterWatchChange(supabase, showId)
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
