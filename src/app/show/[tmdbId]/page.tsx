import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getShowByTmdbId } from '@/lib/library/get-show'
import { getProgress } from '@/lib/library/progress'
import { getWatchedEpisodeIds } from '@/lib/library/watched-episodes'
import { createClient } from '@/lib/supabase/server'
import { tmdbImageUrl } from '@/lib/tmdb/image'
import { FavouriteButton } from './favourite-button'
import { RefreshButton } from './refresh-button'
import { RemoveButton } from './remove-button'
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
    <main className="flex flex-col">
      <div className="relative h-[280px] w-full">
        <div className="poster-fallback absolute inset-0" />
        {backdropUrl ? (
          <Image
            src={backdropUrl}
            alt=""
            fill
            sizes="480px"
            className="object-cover"
            priority
          />
        ) : null}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(25,22,16,.2) 0%, rgba(25,22,16,.55) 55%, #191610 100%)',
          }}
        />
        <Link
          href="/"
          aria-label="Back to dashboard"
          className="absolute top-5 left-5 flex h-[38px] w-[38px] items-center justify-center rounded-full border border-border backdrop-blur-md transition active:scale-[0.96] hover:brightness-125"
          style={{ background: 'rgba(25,22,16,.6)' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f4f1ea" strokeWidth="2">
            <path d="m15 5-7 7 7 7" />
          </svg>
        </Link>
        <div className="absolute inset-x-6 bottom-4 flex items-end gap-4">
          <div className="poster-fallback relative h-[112px] w-[74px] shrink-0 overflow-hidden rounded-xl border border-border shadow-[0_12px_30px_rgba(0,0,0,.5)]">
            {posterUrl ? (
              <Image src={posterUrl} alt={show.name} fill sizes="74px" className="object-cover" />
            ) : null}
          </div>
          <div className="pb-1">
            <h1 className="font-serif text-[26px] leading-[1.05] text-primary">{show.name}</h1>
            <p className="mt-1 text-xs text-secondary">
              {show.vote_count && show.vote_count > 0 ? (
                <span className="text-gold">★ {show.vote_average?.toFixed(1)} · </span>
              ) : null}
              {show.first_air_date ? show.first_air_date.slice(0, 4) : 'Unknown year'}
              {show.genres.length > 0 ? ` · ${show.genres.join(', ')}` : ''}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4 px-6 pt-4">
        {show.overview ? (
          <p className="text-[13px] leading-relaxed text-body">{show.overview}</p>
        ) : null}

        <div className="flex gap-2.5">
          <StatusSelect showId={show.id} tmdbId={tmdbIdNumber} initialStatus={show.watch_status} />
          <FavouriteButton
            showId={show.id}
            tmdbId={tmdbIdNumber}
            initialIsFavourite={show.is_favourite}
          />
          <RefreshButton showId={show.id} tmdbId={tmdbIdNumber} />
          <RemoveButton showId={show.id} name={show.name} />
        </div>

        <div>
          <div className="mb-1.5 flex justify-between text-xs text-muted">
            <span>Progress</span>
            <span className="text-gold">
              {progress.watched} / {progress.total} episodes
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-gold" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>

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
