import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { WatchStatus } from './types'

export async function setWatchStatus(
  supabase: SupabaseClient<Database>,
  showId: string,
  status: WatchStatus,
): Promise<void> {
  const { error } = await supabase
    .from('shows')
    .update({ watch_status: status })
    .eq('id', showId)

  if (error) {
    throw new Error(`Failed to set watch status: ${error.message}`)
  }
}
