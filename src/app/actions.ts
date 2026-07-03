'use server'

import { revalidatePath } from 'next/cache'
import { toggleEpisodeWatched } from '@/lib/library/watched-episodes'
import { createClient } from '@/lib/supabase/server'

export async function markEpisodeWatched(episodeId: string): Promise<void> {
  const supabase = await createClient()
  await toggleEpisodeWatched(supabase, episodeId, true)
  revalidatePath('/')
}
