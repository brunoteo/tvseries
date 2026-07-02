import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Episode } from './types'

export async function getNextUnseenEpisode(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<Episode | null> {
  const { data, error } = await supabase.rpc('next_unseen_episode', {
    p_show_id: showId,
  })

  if (error) {
    throw new Error(`Failed to load next unseen episode: ${error.message}`)
  }

  return data?.[0] ?? null
}
