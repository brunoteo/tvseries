import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Episode } from './types'

/**
 * The next `limit` aired, unwatched episodes, in watch order.
 * `today` is the user's calendar day (YYYY-MM-DD): episodes air on their date there.
 */
export async function getNextUnseenEpisodes(
  supabase: SupabaseClient<Database>,
  showId: string,
  today: string,
  limit: number,
): Promise<Episode[]> {
  const { data, error } = await supabase.rpc('next_unseen_episode', {
    p_show_id: showId,
    p_today: today,
    p_limit: limit,
  })

  if (error) {
    throw new Error(`Failed to load next unseen episode: ${error.message}`)
  }

  return data ?? []
}

export async function getNextUnseenEpisode(
  supabase: SupabaseClient<Database>,
  showId: string,
  today: string,
): Promise<Episode | null> {
  const [next] = await getNextUnseenEpisodes(supabase, showId, today, 1)
  return next ?? null
}
