import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Episode } from './types'

/** `today` is the user's calendar day (YYYY-MM-DD): episodes air on their date there. */
export async function getNextUnseenEpisode(
  supabase: SupabaseClient<Database>,
  showId: string,
  today: string,
): Promise<Episode | null> {
  const { data, error } = await supabase.rpc('next_unseen_episode', {
    p_show_id: showId,
    p_today: today,
  })

  if (error) {
    throw new Error(`Failed to load next unseen episode: ${error.message}`)
  }

  return data?.[0] ?? null
}
