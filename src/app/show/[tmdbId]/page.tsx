import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ShowPreviewScreen } from './show-preview-screen'
import { ShowScreen } from './show-screen'
import { getToday } from '@/lib/date/server'
import { getShowByTmdbId } from '@/lib/library/get-show'
import { getWatchedEpisodeIds } from '@/lib/library/watched-episodes'
import { createClient } from '@/lib/supabase/server'
import { getShowDetails, isTmdbNotFound } from '@/lib/tmdb/client'

export const metadata: Metadata = { title: 'Show' }

async function loadPreview(tmdbId: number) {
  try {
    return await getShowDetails(tmdbId)
  } catch (error) {
    if (isTmdbNotFound(error)) notFound()
    throw error
  }
}

export default async function ShowPage({
  params,
}: {
  params: Promise<{ tmdbId: string }>
}) {
  const { tmdbId } = await params
  if (!/^\d{1,9}$/.test(tmdbId)) notFound()
  const id = Number(tmdbId)

  const supabase = await createClient()
  const result = await getShowByTmdbId(supabase, id)
  if (!result) return <ShowPreviewScreen show={await loadPreview(id)} />

  const [watchedIds, today] = await Promise.all([
    getWatchedEpisodeIds(supabase, result.show.id),
    getToday(),
  ])

  return (
    <ShowScreen
      show={result.show}
      episodes={result.episodes}
      watchedIds={Array.from(watchedIds)}
      today={today}
    />
  )
}
