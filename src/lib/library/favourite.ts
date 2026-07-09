import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

export async function setFavourite(
  supabase: SupabaseClient<Database>,
  showId: string,
  isFavourite: boolean,
): Promise<void> {
  const { error } = await supabase
    .from('shows')
    .update({ is_favourite: isFavourite })
    .eq('id', showId)

  if (error) {
    throw new Error(`Failed to set favourite: ${error.message}`)
  }
}
