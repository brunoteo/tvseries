import Image from 'next/image'
import type { ReactNode } from 'react'
import { BackButton } from '../../ui/back-button'
import { StarIcon } from '../../ui/icons'
import { Poster } from '../../ui/poster'
import { PosterTransition } from '../../ui/show-link'
import { tmdbImageUrl } from '@/lib/tmdb/image'

export function ShowHeader({
  tmdbId,
  name,
  posterPath,
  backdropPath,
  rating,
  year,
  genres = [],
  action,
}: {
  tmdbId: number
  name: string | null
  posterPath: string | null
  backdropPath: string | null
  rating?: number | null
  year?: string | null
  genres?: string[]
  action?: ReactNode
}) {
  const backdropUrl = tmdbImageUrl(backdropPath, 'w780')
  const details = [year, ...genres].filter(Boolean).join(', ')

  return (
    <header className="relative">
      <div className="poster-fallback relative h-[calc(15rem+env(safe-area-inset-top))]">
        {backdropUrl ? (
          <Image
            src={backdropUrl}
            alt=""
            fill
            sizes="(max-width: 448px) 100vw, 448px"
            loading="eager"
            fetchPriority="high"
            className="object-cover"
          />
        ) : null}
        <div className="absolute inset-0 bg-linear-to-b from-canvas/30 via-canvas/20 to-canvas" />
      </div>
      <div className="absolute inset-x-4 top-[calc(env(safe-area-inset-top)+0.75rem)] flex justify-between">
        <BackButton />
        {action}
      </div>
      <div className="relative -mt-20 flex items-end gap-4 px-5">
        <PosterTransition tmdbId={tmdbId}>
          <Poster path={posterPath} sizes="96px" className="w-24 shrink-0 rounded-xl" />
        </PosterTransition>
        <div className="min-w-0 flex-1 pb-1">
          {name ? (
            <h1 className="font-serif text-3xl leading-tight">{name}</h1>
          ) : (
            <div className="skeleton h-8 w-40 rounded" />
          )}
          {details ? <p className="mt-1 text-sm text-secondary">{details}</p> : null}
          {rating ? (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-gold">
              <StarIcon filled size={14} />
              <span className="sr-only">Rated</span>
              {rating.toFixed(1)}
            </p>
          ) : null}
        </div>
      </div>
    </header>
  )
}
