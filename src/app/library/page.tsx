import Image from 'next/image'
import Link from 'next/link'
import { listShows } from '@/lib/library/list-shows'
import type { WatchStatus } from '@/lib/library/types'
import { createClient } from '@/lib/supabase/server'
import { tmdbImageUrl } from '@/lib/tmdb/image'

const FILTERS: { value: WatchStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan' },
  { value: 'completed', label: 'Completed' },
  { value: 'dropped', label: 'Dropped' },
]

const WATCH_STATUSES: WatchStatus[] = [
  'watching',
  'plan_to_watch',
  'completed',
  'dropped',
]

function isWatchStatus(value: string): value is WatchStatus {
  return (WATCH_STATUSES as string[]).includes(value)
}

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  const { status } = await searchParams
  const activeFilter = status && isWatchStatus(status) ? status : 'all'

  const supabase = await createClient()
  const shows = await listShows(
    supabase,
    activeFilter === 'all' ? undefined : activeFilter,
  )

  return (
    <main className="min-h-screen bg-neutral-950 p-6 text-neutral-100">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Library</h1>
          <Link
            href="/"
            className="text-sm text-neutral-400 hover:text-neutral-100"
          >
            ← Dashboard
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {FILTERS.map((filter) => (
            <Link
              key={filter.value}
              href={
                filter.value === 'all' ? '/library' : `/library?status=${filter.value}`
              }
              className={`rounded-md px-3 py-1.5 text-sm ${
                activeFilter === filter.value
                  ? 'bg-neutral-100 text-neutral-900'
                  : 'border border-neutral-700 text-neutral-100 hover:bg-neutral-800'
              }`}
            >
              {filter.label}
            </Link>
          ))}
        </div>

        {shows.length === 0 ? (
          <p className="mt-8 text-neutral-400">No shows here yet.</p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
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
                  className="flex flex-col overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900"
                >
                  <div className="relative aspect-[2/3] bg-neutral-800">
                    {posterUrl ? (
                      <Image
                        src={posterUrl}
                        alt={show.name}
                        fill
                        sizes="(max-width: 640px) 50vw, 25vw"
                        className="object-cover"
                      />
                    ) : null}
                    <div className="absolute inset-x-0 bottom-0 bg-neutral-950/80 p-2">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-700">
                        <div
                          className="h-full bg-neutral-100"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[10px] text-neutral-300">
                        {progress.watched}/{progress.total}
                      </p>
                    </div>
                  </div>
                  <p className="p-3 text-sm font-medium text-neutral-100">
                    {show.name}
                  </p>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </main>
  )
}
