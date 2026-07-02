import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

export interface Progress {
  watched: number
  total: number
}

export async function getProgress(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<Progress> {
  const { data, error } = await supabase
    .from('show_progress')
    .select('watched_episodes, total_episodes')
    .eq('show_id', showId)
    .single()

  if (error) {
    throw new Error(`Failed to load progress: ${error.message}`)
  }

  return { watched: data.watched_episodes ?? 0, total: data.total_episodes ?? 0 }
}
