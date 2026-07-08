'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useTransition } from 'react'
import { markEpisodeWatched } from './actions'
import type { Episode, Show } from '@/lib/library/types'
import { tmdbImageUrl } from '@/lib/tmdb/image'

export function ContinueWatchingHero({
  show,
  nextEpisode,
}: {
  show: Show
  nextEpisode: Episode
}) {
  const [isPending, startTransition] = useTransition()
  const backdropUrl = tmdbImageUrl(show.backdrop_path, 'w500')

  function handleMarkWatched() {
    startTransition(async () => {
      await markEpisodeWatched(nextEpisode.id)
    })
  }

  return (
    <div className="relative aspect-[16/11] overflow-hidden rounded-[22px] transition-transform duration-200 hover:scale-[1.015] active:scale-[0.98]">
      <div className="poster-fallback absolute inset-0" />
      {backdropUrl ? (
        <Image
          src={backdropUrl}
          alt=""
          fill
          sizes="(max-width: 480px) 100vw, 448px"
          className="object-cover"
        />
      ) : null}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(25,22,16,0) 30%, rgba(25,22,16,.95) 100%)',
        }}
      />
      <div className="absolute inset-x-4 bottom-4">
        <Link href={`/show/${show.tmdb_id}`} className="font-serif text-2xl text-primary">
          {show.name}
        </Link>
        <p className="mt-0.5 text-[13px] text-secondary">
          Next · S{nextEpisode.season_number} E{nextEpisode.episode_number}
          {nextEpisode.name ? ` — ${nextEpisode.name}` : ''}
        </p>
        <div className="mt-3.5 flex gap-2.5">
          <Link
            href={`/show/${show.tmdb_id}`}
            className="flex-1 rounded-xl bg-gold py-2.5 text-center text-sm font-semibold text-ink transition active:scale-[0.96] hover:brightness-110"
          >
            ▶ Resume
          </Link>
          <button
            type="button"
            onClick={handleMarkWatched}
            disabled={isPending}
            aria-label="Mark episode watched"
            className="flex w-11 items-center justify-center rounded-xl border border-border bg-overlay text-base text-primary transition active:scale-[0.96] hover:border-gold/40 disabled:opacity-50"
          >
            ✓
          </button>
        </div>
      </div>
    </div>
  )
}

export function ContinueWatchingThumb({
  show,
  nextEpisode,
}: {
  show: Show
  nextEpisode: Episode
}) {
  const thumbUrl = tmdbImageUrl(show.backdrop_path ?? show.poster_path, 'w342')

  return (
    <Link
      href={`/show/${show.tmdb_id}`}
      className="block transition-transform duration-200 hover:scale-[1.015] active:scale-[0.98]"
    >
      <div className="poster-fallback relative aspect-[16/10] overflow-hidden rounded-xl">
        {thumbUrl ? (
          <Image
            src={thumbUrl}
            alt=""
            fill
            sizes="(max-width: 480px) 50vw, 224px"
            className="object-cover"
          />
        ) : null}
        <div
          className="absolute inset-0 flex items-end p-2"
          style={{
            background: 'linear-gradient(180deg, transparent, rgba(25,22,16,.9))',
          }}
        >
          <span className="text-[11px] font-medium text-primary">{show.name}</span>
        </div>
      </div>
      <p className="mt-1.5 text-[11px] text-muted">
        S{nextEpisode.season_number} E{nextEpisode.episode_number}
      </p>
    </Link>
  )
}
