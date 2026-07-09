'use server'

import { revalidatePath } from 'next/cache'
import { setFavourite } from '@/lib/library/favourite'
import { removeShow } from '@/lib/library/remove-show'
import { createClient } from '@/lib/supabase/server'

export async function removeShowFromLibrary(showId: string): Promise<void> {
  const supabase = await createClient()
  await removeShow(supabase, showId)
  revalidatePath('/library')
}

export async function toggleFavouriteFromLibrary(
  showId: string,
  isFavourite: boolean,
): Promise<void> {
  const supabase = await createClient()
  await setFavourite(supabase, showId, isFavourite)
  revalidatePath('/library')
}
