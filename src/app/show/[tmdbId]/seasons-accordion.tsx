'use client'

import { useState, useTransition } from 'react'
import { toggleSeasonWatched, toggleWatched } from './actions'
import type { Episode } from '@/lib/library/types'

interface SeasonGroup {
  seasonNumber: number
  episodes: Episode[]
}

function groupBySeason(episodes: Episode[]): SeasonGroup[] {
  const bySeasonNumber = new Map<number, Episode[]>()
  for (const episode of episodes) {
    const group = bySeasonNumber.get(episode.season_number) ?? []
    group.push(episode)
    bySeasonNumber.set(episode.season_number, group)
  }
  return Array.from(bySeasonNumber.entries())
    .sort(([a], [b]) => a - b)
    .map(([seasonNumber, seasonEpisodes]) => ({
      seasonNumber,
      episodes: seasonEpisodes,
    }))
}

function seasonLabel(seasonNumber: number): string {
  return seasonNumber === 0 ? 'Specials' : `Season ${seasonNumber}`
}

export function SeasonsAccordion({
  showId,
  tmdbId,
  episodes,
  initialWatchedIds,
}: {
  showId: string
  tmdbId: number
  episodes: Episode[]
  initialWatchedIds: string[]
}) {
  const [watchedIds, setWatchedIds] = useState<Set<string>>(
    () => new Set(initialWatchedIds),
  )
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [, startTransition] = useTransition()

  const seasons = groupBySeason(episodes)

  function toggleExpanded(seasonNumber: number) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(seasonNumber)) {
        next.delete(seasonNumber)
      } else {
        next.add(seasonNumber)
      }
      return next
    })
  }

  function handleEpisodeToggle(episodeId: string, watched: boolean) {
    setWatchedIds((prev) => {
      const next = new Set(prev)
      if (watched) {
        next.add(episodeId)
      } else {
        next.delete(episodeId)
      }
      return next
    })
    startTransition(async () => {
      await toggleWatched(tmdbId, episodeId, watched)
    })
  }

  function handleSeasonToggle(
    seasonNumber: number,
    seasonEpisodes: Episode[],
    watched: boolean,
  ) {
    setWatchedIds((prev) => {
      const next = new Set(prev)
      for (const episode of seasonEpisodes) {
        if (watched) {
          next.add(episode.id)
        } else {
          next.delete(episode.id)
        }
      }
      return next
    })
    startTransition(async () => {
      await toggleSeasonWatched(tmdbId, showId, seasonNumber, watched)
    })
  }

  return (
    <div className="mt-8 flex flex-col gap-2">
      {seasons.map(({ seasonNumber, episodes: seasonEpisodes }) => {
        const allWatched = seasonEpisodes.every((episode) =>
          watchedIds.has(episode.id),
        )
        const isExpanded = expanded.has(seasonNumber)
        const watchedCount = seasonEpisodes.filter((episode) =>
          watchedIds.has(episode.id),
        ).length

        return (
          <div
            key={seasonNumber}
            className="rounded-lg border border-neutral-800 bg-neutral-900"
          >
            <div className="flex items-center justify-between gap-4 p-4">
              <button
                type="button"
                onClick={() => toggleExpanded(seasonNumber)}
                className="flex-1 text-left text-sm font-medium text-neutral-100"
              >
                {isExpanded ? '▾' : '▸'} {seasonLabel(seasonNumber)}{' '}
                <span className="text-neutral-400">
                  ({watchedCount}/{seasonEpisodes.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleSeasonToggle(seasonNumber, seasonEpisodes, !allWatched)
                }
                className="shrink-0 rounded-md border border-neutral-700 px-3 py-1 text-xs text-neutral-100 hover:bg-neutral-800"
              >
                {allWatched ? 'Mark season unwatched' : 'Mark season watched'}
              </button>
            </div>

            {isExpanded ? (
              <ul className="flex flex-col gap-3 border-t border-neutral-800 p-4">
                {seasonEpisodes.map((episode) => (
                  <li key={episode.id} className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={watchedIds.has(episode.id)}
                      onChange={(event) =>
                        handleEpisodeToggle(episode.id, event.target.checked)
                      }
                      className="mt-1"
                    />
                    <div>
                      <p className="text-sm text-neutral-100">
                        E{episode.episode_number} · {episode.name ?? 'Untitled'}
                      </p>
                      <p className="text-xs text-neutral-400">
                        {episode.air_date ?? 'Unknown air date'}
                      </p>
                      {episode.overview ? (
                        <p className="mt-1 text-xs text-neutral-500">
                          {episode.overview}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
