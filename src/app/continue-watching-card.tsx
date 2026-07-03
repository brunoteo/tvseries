'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useTransition } from 'react'
import { markEpisodeWatched } from './actions'
import type { Episode, Show } from '@/lib/library/types'
import { tmdbImageUrl } from '@/lib/tmdb/image'

export function ContinueWatchingCard({
  show,
  nextEpisode,
}: {
  show: Show
  nextEpisode: Episode
}) {
  const [isPending, startTransition] = useTransition()
  const posterUrl = tmdbImageUrl(show.poster_path)

  function handleMarkWatched() {
    startTransition(async () => {
      await markEpisodeWatched(nextEpisode.id)
    })
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900">
      <Link href={`/show/${show.tmdb_id}`} className="relative aspect-[2/3] bg-neutral-800">
        {posterUrl ? (
          <Image
            src={posterUrl}
            alt={show.name}
            fill
            sizes="(max-width: 640px) 50vw, 25vw"
            className="object-cover"
          />
        ) : null}
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <Link
          href={`/show/${show.tmdb_id}`}
          className="text-sm font-medium text-neutral-100 hover:underline"
        >
          {show.name}
        </Link>
        <p className="text-xs text-neutral-400">
          S{nextEpisode.season_number}E{nextEpisode.episode_number} ·{' '}
          {nextEpisode.name ?? 'Untitled'}
        </p>
        <button
          type="button"
          onClick={handleMarkWatched}
          disabled={isPending}
          className="mt-auto rounded-md border border-neutral-700 px-3 py-1.5 text-sm text-neutral-100 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? 'Marking…' : 'Mark watched'}
        </button>
      </div>
    </div>
  )
}
