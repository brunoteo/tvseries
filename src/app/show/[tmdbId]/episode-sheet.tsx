'use client'

import Image from 'next/image'
import { useState } from 'react'
import { CheckIcon, StarIcon } from '../../ui/icons'
import { Sheet } from '../../ui/sheet'
import { formatRelativeDate, hasAired } from '@/lib/date/date'
import type { Episode } from '@/lib/library/types'
import { tmdbImageUrl } from '@/lib/tmdb/image'

export function EpisodeSheet({
  episode,
  watched,
  today,
  onClose,
  onToggle,
}: {
  episode: Episode | null
  watched: boolean
  today: string
  onClose: () => void
  onToggle: (episode: Episode, watched: boolean) => void
}) {
  // Keeps the content on screen while the sheet slides out.
  const [shown, setShown] = useState({ episode, watched })
  if (episode && (shown.episode !== episode || shown.watched !== watched)) {
    setShown({ episode, watched })
  }
  const current = shown.episode

  return (
    <Sheet open={episode !== null} onClose={onClose} title={current?.name ?? 'Episode'}>
      {current ? (
        <EpisodeDetails
          episode={current}
          watched={shown.watched}
          today={today}
          onToggle={onToggle}
        />
      ) : null}
    </Sheet>
  )
}

function EpisodeDetails({
  episode,
  watched,
  today,
  onToggle,
}: {
  episode: Episode
  watched: boolean
  today: string
  onToggle: (episode: Episode, watched: boolean) => void
}) {
  const stillUrl = tmdbImageUrl(episode.still_path, 'w780')
  const isFuture = episode.air_date !== null && !hasAired(episode.air_date, today)
  const place =
    episode.season_number === 0
      ? `Special ${episode.episode_number}`
      : `Season ${episode.season_number}, episode ${episode.episode_number}`

  return (
    <div className="flex flex-col gap-4">
      <div className="text-sm text-secondary">
        <p>{place}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
          <span>
            {episode.air_date ? formatRelativeDate(episode.air_date, today) : 'No date yet'}
          </span>
          {episode.runtime ? <span>{episode.runtime} min</span> : null}
          {episode.vote_count ? (
            <span className="flex items-center gap-1 text-gold">
              <StarIcon filled size={13} />
              <span className="sr-only">Rated</span>
              {episode.vote_average?.toFixed(1)}
            </span>
          ) : null}
        </p>
      </div>
      {stillUrl ? (
        <div className="poster-fallback relative aspect-video overflow-hidden rounded-2xl">
          <Image
            src={stillUrl}
            alt=""
            fill
            sizes="(max-width: 448px) 100vw, 448px"
            className="object-cover"
          />
        </div>
      ) : null}
      {episode.overview ? (
        <p className="text-base leading-relaxed text-secondary">{episode.overview}</p>
      ) : null}
      {isFuture && !watched ? null : (
        <button
          type="button"
          onClick={() => onToggle(episode, !watched)}
          className={`pressable flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl text-base font-semibold ${
            watched ? 'border border-border text-primary' : 'bg-gold text-ink'
          }`}
        >
          <CheckIcon />
          {watched ? 'Unmark' : 'Mark watched'}
        </button>
      )}
    </div>
  )
}
