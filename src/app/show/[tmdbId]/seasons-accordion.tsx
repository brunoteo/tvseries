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
    .map(([seasonNumber, seasonEpisodes]) => ({ seasonNumber, episodes: seasonEpisodes }))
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
  const [watchedIds, setWatchedIds] = useState<Set<string>>(() => new Set(initialWatchedIds))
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

  function handleSeasonToggle(seasonNumber: number, seasonEpisodes: Episode[], watched: boolean) {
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
    <div className="mt-2 flex flex-col gap-2.5 pb-10">
      {seasons.map(({ seasonNumber, episodes: seasonEpisodes }) => {
        const allWatched = seasonEpisodes.every((episode) => watchedIds.has(episode.id))
        const isExpanded = expanded.has(seasonNumber)
        const watchedCount = seasonEpisodes.filter((episode) => watchedIds.has(episode.id)).length

        return (
          <div key={seasonNumber} className="overflow-hidden rounded-2xl border border-border-soft bg-surface">
            <div className="flex items-center justify-between gap-4 p-4 transition-colors hover:bg-white/[0.02]">
              <button
                type="button"
                onClick={() => toggleExpanded(seasonNumber)}
                className="flex-1 text-left text-[15px] font-semibold text-primary"
              >
                {seasonLabel(seasonNumber)}{' '}
                <span className="font-normal text-muted">
                  {watchedCount}/{seasonEpisodes.length}
                </span>
                <span
                  className={`ml-2 inline-block text-xs text-muted transition-transform duration-150 ${
                    isExpanded ? 'rotate-90' : ''
                  }`}
                >
                  ▸
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleSeasonToggle(seasonNumber, seasonEpisodes, !allWatched)}
                className="shrink-0 rounded-full border px-2.5 py-1 text-[11px] transition active:scale-[0.96] hover:bg-[rgba(231,183,104,.08)]"
                style={{ borderColor: 'rgba(231,183,104,.35)', color: '#e7b768' }}
              >
                {allWatched ? 'Mark unwatched' : 'Mark all'}
              </button>
            </div>

            {isExpanded ? (
              <ul className="flex flex-col gap-1 border-t border-border-soft px-2 py-1.5">
                {seasonEpisodes.map((episode) => {
                  const watched = watchedIds.has(episode.id)
                  return (
                    <li key={episode.id}>
                      <label className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-white/[0.02] focus-within:ring-2 focus-within:ring-gold/40">
                        <input
                          type="checkbox"
                          checked={watched}
                          onChange={(event) => handleEpisodeToggle(episode.id, event.target.checked)}
                          className="sr-only"
                        />
                        <span
                          className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-[1.6px] transition-all duration-150"
                          style={
                            watched
                              ? { background: '#e7b768', borderColor: '#e7b768' }
                              : { borderColor: 'rgba(255,255,255,.2)' }
                          }
                        >
                          {watched ? (
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#241f14" strokeWidth="3">
                              <path d="m5 12 5 5 9-11" />
                            </svg>
                          ) : null}
                        </span>
                        <span
                          className={`flex-1 text-[13px] ${watched ? 'text-primary' : 'text-secondary'}`}
                        >
                          E{episode.episode_number} · {episode.name ?? 'Untitled'}
                        </span>
                        <span className="text-[11px] text-faint">{episode.air_date ?? 'Unknown'}</span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
