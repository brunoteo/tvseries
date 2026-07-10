'use client'

import { useState, useTransition } from 'react'
import { markEpisodesWatchedBulk, toggleSeasonWatched, toggleWatched } from './actions'
import { CatchUpModal } from './catch-up-modal'
import { findPriorUnwatched } from '@/lib/library/catch-up'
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

  type PendingCatchUp =
    | { kind: 'episode'; episodeId: string; priorIds: string[] }
    | { kind: 'season'; seasonNumber: number; seasonEpisodeIds: string[]; priorIds: string[] }

  const [pendingCatchUp, setPendingCatchUp] = useState<PendingCatchUp | null>(null)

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

  function commitEpisodeWatched(episodeId: string, watched: boolean) {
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

  function handleEpisodeToggle(episodeId: string, watched: boolean) {
    if (watched) {
      const target = episodes.find((episode) => episode.id === episodeId)
      if (target) {
        const priorIds = findPriorUnwatched(episodes, watchedIds, {
          seasonNumber: target.season_number,
          episodeNumber: target.episode_number,
        }).map((episode) => episode.id)
        if (priorIds.length > 0) {
          setPendingCatchUp({ kind: 'episode', episodeId, priorIds })
          return
        }
      }
    }
    commitEpisodeWatched(episodeId, watched)
  }

  function commitSeasonWatched(seasonNumber: number, seasonEpisodes: Episode[], watched: boolean) {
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

  function handleSeasonToggle(seasonNumber: number, seasonEpisodes: Episode[], watched: boolean) {
    if (watched) {
      const firstEpisode = seasonEpisodes.reduce((earliest, episode) =>
        episode.episode_number < earliest.episode_number ? episode : earliest,
      )
      const priorIds = findPriorUnwatched(episodes, watchedIds, {
        seasonNumber,
        episodeNumber: firstEpisode.episode_number,
      }).map((episode) => episode.id)
      if (priorIds.length > 0) {
        setPendingCatchUp({
          kind: 'season',
          seasonNumber,
          seasonEpisodeIds: seasonEpisodes.map((episode) => episode.id),
          priorIds,
        })
        return
      }
    }
    commitSeasonWatched(seasonNumber, seasonEpisodes, watched)
  }

  function resolvePendingWithCatchUp() {
    if (!pendingCatchUp) return
    const targetIds =
      pendingCatchUp.kind === 'episode'
        ? [pendingCatchUp.episodeId]
        : pendingCatchUp.seasonEpisodeIds
    const allIds = [...pendingCatchUp.priorIds, ...targetIds]

    setWatchedIds((prev) => {
      const next = new Set(prev)
      for (const id of allIds) next.add(id)
      return next
    })
    startTransition(async () => {
      await markEpisodesWatchedBulk(tmdbId, showId, allIds)
    })
    setPendingCatchUp(null)
  }

  function resolvePendingWithJustThisOne() {
    if (!pendingCatchUp) return
    if (pendingCatchUp.kind === 'episode') {
      commitEpisodeWatched(pendingCatchUp.episodeId, true)
    } else {
      const seasonEpisodes = episodes.filter((episode) =>
        pendingCatchUp.seasonEpisodeIds.includes(episode.id),
      )
      commitSeasonWatched(pendingCatchUp.seasonNumber, seasonEpisodes, true)
    }
    setPendingCatchUp(null)
  }

  return (
    <>
    {pendingCatchUp ? (
      <CatchUpModal
        priorCount={pendingCatchUp.priorIds.length}
        onMarkPrevious={resolvePendingWithCatchUp}
        onJustThisOne={resolvePendingWithJustThisOne}
        onDismiss={() => setPendingCatchUp(null)}
      />
    ) : null}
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
                        <span className="flex shrink-0 items-center gap-3 text-[11px] tabular-nums">
                          <span className="flex w-9 items-center justify-end gap-1 text-gold">
                            {episode.vote_count && episode.vote_count > 0 ? (
                              <>
                                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                                  <path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 21 12 17.27 5.82 21 7 14.14 2 9.27l6.91-1.01L12 2z" />
                                </svg>
                                {episode.vote_average?.toFixed(1)}
                              </>
                            ) : null}
                          </span>
                          <span className="w-[70px] text-right text-faint">
                            {episode.air_date ?? 'Unknown'}
                          </span>
                        </span>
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
    </>
  )
}
