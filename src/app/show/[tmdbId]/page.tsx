import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getShowByTmdbId } from '@/lib/library/get-show'
import { getProgress } from '@/lib/library/progress'
import { getWatchedEpisodeIds } from '@/lib/library/watched-episodes'
import { createClient } from '@/lib/supabase/server'
import { tmdbImageUrl } from '@/lib/tmdb/image'
import { RefreshButton } from './refresh-button'
import { SeasonsAccordion } from './seasons-accordion'
import { StatusSelect } from './status-select'

export default async function ShowDetailPage({
  params,
}: {
  params: Promise<{ tmdbId: string }>
}) {
  const { tmdbId } = await params
  const tmdbIdNumber = Number(tmdbId)

  const supabase = await createClient()
  const result = await getShowByTmdbId(supabase, tmdbIdNumber)
  if (!result) notFound()

  const { show, episodes } = result

  const [watchedIds, progress] = await Promise.all([
    getWatchedEpisodeIds(supabase, show.id),
    getProgress(supabase, show.id),
  ])

  const backdropUrl = tmdbImageUrl(show.backdrop_path, 'original')
  const posterUrl = tmdbImageUrl(show.poster_path)
  const progressPercent =
    progress.total > 0 ? Math.round((progress.watched / progress.total) * 100) : 0

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100">
      <div className="relative h-64 w-full bg-neutral-900 sm:h-80">
        <Link
          href="/"
          className="absolute left-4 top-4 z-10 rounded-md bg-neutral-950/70 px-3 py-1.5 text-sm text-neutral-100 hover:bg-neutral-900"
        >
          ← Dashboard
        </Link>
        {backdropUrl ? (
          <Image
            src={backdropUrl}
            alt=""
            fill
            sizes="100vw"
            className="object-cover opacity-40"
            priority
          />
        ) : null}
      </div>

      <div className="mx-auto flex max-w-4xl flex-col gap-6 px-6 pb-16 sm:flex-row sm:items-start">
        <div className="relative -mt-24 aspect-[2/3] w-40 shrink-0 overflow-hidden rounded-lg border border-neutral-800 bg-neutral-800 sm:w-56">
          {posterUrl ? (
            <Image
              src={posterUrl}
              alt={show.name}
              fill
              sizes="224px"
              className="object-cover"
            />
          ) : null}
        </div>

        <div className="flex flex-1 flex-col gap-4 pt-4">
          <div>
            <h1 className="text-2xl font-semibold">{show.name}</h1>
            <p className="mt-1 text-sm text-neutral-400">
              {show.status ?? 'Unknown status'}
              {show.first_air_date ? ` · ${show.first_air_date.slice(0, 4)}` : ''}
              {show.genres.length > 0 ? ` · ${show.genres.join(', ')}` : ''}
            </p>
          </div>

          {show.overview ? (
            <p className="text-sm text-neutral-300">{show.overview}</p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <StatusSelect
              showId={show.id}
              tmdbId={tmdbIdNumber}
              initialStatus={show.watch_status}
            />
            <RefreshButton showId={show.id} tmdbId={tmdbIdNumber} />
          </div>

          <div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-800">
              <div
                className="h-full bg-neutral-100"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              {progress.watched}/{progress.total} episodes
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-6 pb-16">
        <SeasonsAccordion
          showId={show.id}
          tmdbId={tmdbIdNumber}
          episodes={episodes}
          initialWatchedIds={Array.from(watchedIds)}
        />
      </div>
    </main>
  )
}
