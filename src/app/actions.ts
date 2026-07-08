'use server'

import { revalidatePath } from 'next/cache'
import { listShowRefreshRefs } from '@/lib/library/list-show-refresh-refs'
import { toggleEpisodeWatched } from '@/lib/library/watched-episodes'
import type { ShowRefreshRef } from '@/lib/library/types'
import { createClient } from '@/lib/supabase/server'

export async function markEpisodeWatched(episodeId: string): Promise<void> {
  const supabase = await createClient()
  await toggleEpisodeWatched(supabase, episodeId, true)
  revalidatePath('/')
}

export async function getShowRefreshList(): Promise<ShowRefreshRef[]> {
  const supabase = await createClient()
  return listShowRefreshRefs(supabase)
}

export async function revalidateLibraryViews(): Promise<void> {
  revalidatePath('/')
  revalidatePath('/library')
}
