import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

export async function removeShow(
  supabase: SupabaseClient<Database>,
  showId: string,
): Promise<void> {
  const { error } = await supabase.from('shows').delete().eq('id', showId)

  if (error) {
    throw new Error(`Failed to remove show: ${error.message}`)
  }
}
