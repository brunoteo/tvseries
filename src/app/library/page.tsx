import Image from 'next/image'
import Link from 'next/link'
import { listShows, type LibraryFilter } from '@/lib/library/list-shows'
import type { WatchStatus } from '@/lib/library/types'
import { createClient } from '@/lib/supabase/server'
import { tmdbImageUrl } from '@/lib/tmdb/image'
import { FavouriteCardButton } from './favourite-card-button'
import { RemoveCardButton } from './remove-card-button'

const FILTERS: { value: LibraryFilter | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan' },
  { value: 'completed', label: 'Completed' },
  { value: 'dropped', label: 'Dropped' },
  { value: 'favourite', label: 'Favourites' },
]

const WATCH_STATUSES: WatchStatus[] = [
  'watching',
  'plan_to_watch',
  'completed',
  'dropped',
]

const STATUS_LABEL: Record<WatchStatus, string> = Object.fromEntries(
  FILTERS.filter((filter): filter is { value: WatchStatus; label: string } =>
    (WATCH_STATUSES as string[]).includes(filter.value),
  ).map((filter) => [filter.value, filter.label]),
) as Record<WatchStatus, string>

function isLibraryFilter(value: string): value is LibraryFilter {
  return (WATCH_STATUSES as string[]).includes(value) || value === 'favourite'
}

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  const { status } = await searchParams
  const activeFilter = status && isLibraryFilter(status) ? status : 'all'

  const supabase = await createClient()
  const shows = await listShows(
    supabase,
    activeFilter === 'all' ? undefined : activeFilter,
  )

  return (
    <main className="flex flex-col gap-5 px-6 pt-4">
      <div>
        <h1 className="font-serif text-[32px] text-primary">Library</h1>
        <p className="mt-0.5 text-[13px] text-muted">{shows.length} shows</p>
      </div>

      <div className="-mx-6 flex gap-2.5 overflow-x-auto px-6">
        {FILTERS.map((filter) => (
          <Link
            key={filter.value}
            href={filter.value === 'all' ? '/library' : `/library?status=${filter.value}`}
            className={`shrink-0 rounded-full px-4 py-2 text-sm whitespace-nowrap transition active:scale-[0.96] ${
              activeFilter === filter.value
                ? 'bg-gold font-semibold text-ink'
                : 'border border-border bg-surface-strong text-secondary'
            }`}
          >
            {filter.label}
          </Link>
        ))}
      </div>

      {shows.length === 0 ? (
        <p className="text-sm text-body">No shows here yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {shows.map(({ show, progress }) => {
            const posterUrl = tmdbImageUrl(show.poster_path)
            const progressPercent =
              progress.total > 0
                ? Math.round((progress.watched / progress.total) * 100)
                : 0

            return (
              <Link
                key={show.id}
                href={`/show/${show.tmdb_id}`}
                className="block transition-transform duration-200 hover:scale-[1.015] active:scale-[0.98]"
              >
                <div className="poster-fallback relative aspect-[2/3] overflow-hidden rounded-2xl">
                  {posterUrl ? (
                    <Image
                      src={posterUrl}
                      alt={show.name}
                      fill
                      sizes="(max-width: 480px) 50vw, 224px"
                      className="object-cover"
                    />
                  ) : null}
                  <span
                    className="absolute top-2.5 left-2.5 rounded-full px-2 py-0.5 text-[10px] font-semibold text-gold backdrop-blur-sm"
                    style={{ background: 'rgba(25,22,16,.7)' }}
                  >
                    {progressPercent}%
                  </span>
                  {show.vote_count && show.vote_count > 0 ? (
                    <span
                      className="absolute bottom-2.5 left-2.5 rounded-full px-2 py-0.5 text-[10px] font-semibold text-gold backdrop-blur-sm"
                      style={{ background: 'rgba(25,22,16,.7)' }}
                    >
                      ★ {show.vote_average?.toFixed(1)}
                    </span>
                  ) : null}
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
                    <div className="h-full bg-gold" style={{ width: `${progressPercent}%` }} />
                  </div>
                  <RemoveCardButton showId={show.id} name={show.name} />
                  <FavouriteCardButton showId={show.id} isFavourite={show.is_favourite} />
                </div>
                <p className="mt-2 font-serif text-base text-primary">{show.name}</p>
                <p className="text-[11px] text-muted">
                  {progress.watched} / {progress.total} · {STATUS_LABEL[show.watch_status]}
                </p>
              </Link>
            )
          })}
        </div>
      )}
    </main>
  )
}
