import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { ShowRefreshRef } from './types'

export async function listShowRefreshRefs(
  supabase: SupabaseClient<Database>,
): Promise<ShowRefreshRef[]> {
  const { data: shows, error } = await supabase
    .from('shows')
    .select('id, tmdb_id, name')
    .order('added_at', { ascending: false })

  if (error) {
    throw new Error(`Failed to load shows for refresh: ${error.message}`)
  }

  return (shows ?? []).map((show) => ({
    id: show.id,
    tmdbId: show.tmdb_id,
    name: show.name,
  }))
}
