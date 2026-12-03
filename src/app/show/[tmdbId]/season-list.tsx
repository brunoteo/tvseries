'use client'

import { useState } from 'react'
import { ForwardIcon, StarIcon } from '../../ui/icons'
import { WatchedToggle } from '../../ui/watched-toggle'
import { formatRelativeDate, hasAired } from '@/lib/date/date'
import type { Episode } from '@/lib/library/types'

interface SeasonGroup {
  seasonNumber: number
  episodes: Episode[]
}

/** In order, with the specials (season 0) last. */
function groupBySeason(episodes: Episode[]): SeasonGroup[] {
  const groups = new Map<number, Episode[]>()
  for (const episode of episodes) {
    groups.set(episode.season_number, [...(groups.get(episode.season_number) ?? []), episode])
  }
  const position = (seasonNumber: number) => (seasonNumber === 0 ? Infinity : seasonNumber)
  return Array.from(groups, ([seasonNumber, group]) => ({ seasonNumber, episodes: group })).sort(
    (a, b) => position(a.seasonNumber) - position(b.seasonNumber),
  )
}

export function SeasonList({
  episodes,
  watchedIds,
  today,
  currentSeason,
  onToggleEpisode,
  onToggleSeason,
  onOpenEpisode,
}: {
  episodes: Episode[]
  watchedIds: Set<string>
  today: string
  currentSeason: number | null
  onToggleEpisode: (episode: Episode, watched: boolean) => void
  onToggleSeason: (seasonNumber: number, episodes: Episode[], watched: boolean) => void
  onOpenEpisode: (episode: Episode) => void
}) {
  // Fixed on arrival: marking the last episode must not open or close seasons.
  const [initiallyOpen] = useState(currentSeason)

  return (
    <section aria-label="Seasons" className="flex flex-col gap-2.5">
      {groupBySeason(episodes).map(({ seasonNumber, episodes: seasonEpisodes }) => {
        const watchedCount = seasonEpisodes.filter((episode) => watchedIds.has(episode.id)).length
        const aired = seasonEpisodes.filter((episode) => hasAired(episode.air_date, today))
        const allAiredWatched =
          watchedCount > 0 && aired.every((episode) => watchedIds.has(episode.id))
        const name = seasonNumber === 0 ? 'Specials' : `Season ${seasonNumber}`

        return (
          <details
            key={seasonNumber}
            open={seasonNumber === initiallyOpen}
            className="season overflow-hidden rounded-2xl bg-surface-strong"
          >
            <summary className="flex min-h-14 cursor-pointer items-center gap-2.5 px-4 text-base font-semibold">
              <ForwardIcon size={16} className="chevron shrink-0 text-muted" />
              {name}
              <span className="ml-auto text-sm font-normal text-muted tabular-nums">
                {watchedCount} of {seasonEpisodes.length}
              </span>
            </summary>

            {aired.length > 0 || watchedCount > 0 ? (
              <button
                type="button"
                onClick={() => onToggleSeason(seasonNumber, seasonEpisodes, !allAiredWatched)}
                className="min-h-11 w-full border-t border-border-soft px-4 text-left text-sm text-gold"
              >
                {allAiredWatched ? `Unmark ${name}` : `Mark ${name} watched`}
              </button>
            ) : null}

            <ul className="border-t border-border-soft">
              {seasonEpisodes.map((episode) => (
                <EpisodeRow
                  key={episode.id}
                  episode={episode}
                  watched={watchedIds.has(episode.id)}
                  today={today}
                  onToggle={(watched) => onToggleEpisode(episode, watched)}
                  onOpen={() => onOpenEpisode(episode)}
                />
              ))}
            </ul>
          </details>
        )
      })}
    </section>
  )
}

function EpisodeRow({
  episode,
  watched,
  today,
  onToggle,
  onOpen,
}: {
  episode: Episode
  watched: boolean
  today: string
  onToggle: (watched: boolean) => void
  onOpen: () => void
}) {
  const isFuture = episode.air_date !== null && !hasAired(episode.air_date, today)
  const name = episode.name ?? 'Untitled'

  return (
    <li className="flex items-center border-b border-border-soft pl-1.5 last:border-b-0">
      {isFuture && !watched ? (
        <span className="size-12 shrink-0" />
      ) : (
        <WatchedToggle
          label={`Episode ${episode.episode_number} ${name} watched`}
          watched={watched}
          onChange={onToggle}
        />
      )}
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 pr-4 pl-1 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className={`block text-base leading-snug ${watched ? 'text-secondary' : ''}`}>
            <span className="text-muted tabular-nums">{episode.episode_number}</span> {name}
          </span>
          <span className="block text-sm text-muted">
            {episode.air_date ? formatRelativeDate(episode.air_date, today) : 'No date yet'}
          </span>
        </span>
        {episode.vote_count ? (
          <span className="flex shrink-0 items-center gap-1 text-sm text-gold tabular-nums">
            <StarIcon filled size={12} />
            <span className="sr-only">Rated</span>
            {episode.vote_average?.toFixed(1)}
          </span>
        ) : null}
      </button>
    </li>
  )
}
