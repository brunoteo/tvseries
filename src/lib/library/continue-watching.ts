import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { todayIn } from '@/lib/date/date'
import type { Episode, Show } from './types'

export interface ContinueWatchingItem {
  show: Show
  nextEpisode: Episode
  /** The aired, unseen episode after `nextEpisode`: the card moves to it once that is watched. */
  followingEpisode: Episode | null
  /** Aired episodes left to watch, the next one included. */
  remaining: number
}

/** One entry of the `continue_watching` database function. */
interface QueueRow {
  show: Show
  next_episodes: Episode[]
  remaining: number
}

/**
 * Watching shows with an aired, unseen episode, most recently watched first;
 * shows never watched go last, oldest added first.
 */
export async function getContinueWatching(
  supabase: SupabaseClient<Database>,
  today: string = todayIn('UTC'),
): Promise<ContinueWatchingItem[]> {
  const { data, error } = await supabase.rpc('continue_watching', { p_today: today })

  if (error) {
    throw new Error(`Failed to load the watch queue: ${error.message}`)
  }

  return (data as unknown as QueueRow[]).map(({ show, next_episodes, remaining }) => ({
    show,
    nextEpisode: next_episodes[0],
    followingEpisode: next_episodes[1] ?? null,
    remaining,
  }))
}
