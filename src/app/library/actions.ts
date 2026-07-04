'use server'

import { revalidatePath } from 'next/cache'
import { removeShow } from '@/lib/library/remove-show'
import { createClient } from '@/lib/supabase/server'

export async function removeShowFromLibrary(showId: string): Promise<void> {
  const supabase = await createClient()
  await removeShow(supabase, showId)
  revalidatePath('/library')
}
