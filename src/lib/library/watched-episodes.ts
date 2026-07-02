import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

export async function toggleEpisodeWatched(
  supabase: SupabaseClient<Database>,
  episodeId: string,
  watched: boolean,
): Promise<void> {
  if (watched) {
    const { error } = await supabase.from('watched_episodes').upsert(
      { episode_id: episodeId },
      { onConflict: 'user_id,episode_id', ignoreDuplicates: true },
    )
    if (error) {
      throw new Error(`Failed to mark episode watched: ${error.message}`)
    }
    return
  }

  const { error } = await supabase
    .from('watched_episodes')
    .delete()
    .eq('episode_id', episodeId)

  if (error) {
    throw new Error(`Failed to mark episode unwatched: ${error.message}`)
  }
}
