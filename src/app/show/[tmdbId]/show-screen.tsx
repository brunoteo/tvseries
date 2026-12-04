'use client'

import { useRouter } from 'next/navigation'
import { useOptimistic, useState, useTransition } from 'react'
import { CatchUpSheet, type CatchUp } from './catch-up-sheet'
import { EpisodeSheet } from './episode-sheet'
import { NextUpCard } from './next-up-card'
import { Overview } from './overview'
import { SeasonList } from './season-list'
import { ShowHeader } from './show-header'
import { attempt, type ActionResult } from '../../action-result'
import {
  refreshShowFromTmdb,
  setEpisodeWatched,
  setEpisodesWatched,
  setSeasonWatched,
} from '../../actions'
import { DownIcon, MoreIcon, RefreshIcon, StarIcon } from '../../ui/icons'
import { RemoveShow } from '../../ui/remove-show'
import { Sheet, SheetAction } from '../../ui/sheet'
import { SAVE_FAILED, useToast } from '../../ui/toast'
import { useShowActions } from '../../ui/use-show-actions'
import { WATCH_STATUS_OPTIONS } from '../../ui/watch-status'
import { hasAired } from '@/lib/date/date'
import { findPriorUnwatched } from '@/lib/library/catch-up'
import { findNextUp } from '@/lib/library/next-up'
import type { Episode, Show, WatchStatus } from '@/lib/library/types'
import type { WatchChange } from '@/lib/library/watched-episodes'

interface WatchUpdate {
  ids: string[]
  watched: boolean
}

function applyUpdate(current: ReadonlySet<string>, { ids, watched }: WatchUpdate) {
  const next = new Set(current)
  for (const id of ids) {
    if (watched) next.add(id)
    else next.delete(id)
  }
  return next
}

export function ShowScreen({
  show,
  episodes,
  watchedIds: savedWatchedIds,
  today,
}: {
  show: Show
  episodes: Episode[]
  watchedIds: string[]
  today: string
}) {
  const router = useRouter()
  const toast = useToast()
  const [, startTransition] = useTransition()
  const [isRefreshing, startRefresh] = useTransition()
  const [watchedIds, updateWatched] = useOptimistic<Set<string>, WatchUpdate>(
    new Set(savedWatchedIds),
    applyUpdate,
  )
  const { status, isFavourite, changeStatus, toggleFavourite } = useShowActions(show)

  const [catchUp, setCatchUp] = useState<CatchUp | null>(null)
  const [openEpisodeId, setOpenEpisodeId] = useState<string | null>(null)
  const [optionsOpen, setOptionsOpen] = useState(false)

  const nextUp = findNextUp(episodes, watchedIds, today)
  const regular = episodes.filter((episode) => episode.season_number > 0)
  const watchedCount = regular.filter((episode) => watchedIds.has(episode.id)).length
  const openEpisode = episodes.find((episode) => episode.id === openEpisodeId) ?? null

  function save(
    update: WatchUpdate,
    message: string,
    action: () => Promise<ActionResult<WatchChange>>,
  ) {
    startTransition(async () => {
      updateWatched(update)
      const result = await attempt(action)
      toast(result.ok ? { message, undo: result.data } : { message: SAVE_FAILED })
    })
  }

  function priorTo(seasonNumber: number, episodeNumber: number): string[] {
    return findPriorUnwatched(episodes, watchedIds, { seasonNumber, episodeNumber }, today).map(
      (episode) => episode.id,
    )
  }

  function saveEpisode(episode: Episode, watched: boolean) {
    const code = `S${episode.season_number} E${episode.episode_number}`
    save({ ids: [episode.id], watched }, `${code} ${watched ? 'watched' : 'unmarked'}.`, () =>
      setEpisodeWatched(episode.id, watched),
    )
  }

  function saveSeason(seasonNumber: number, ids: string[], watched: boolean) {
    const name = seasonNumber === 0 ? 'Specials' : `Season ${seasonNumber}`
    save({ ids, watched }, `${name} ${watched ? 'watched' : 'unmarked'}.`, () =>
      setSeasonWatched(show.id, seasonNumber, watched),
    )
  }

  function handleEpisode(episode: Episode, watched: boolean) {
    const priorIds = watched ? priorTo(episode.season_number, episode.episode_number) : []
    if (priorIds.length === 0) {
      saveEpisode(episode, watched)
      return
    }
    setOpenEpisodeId(null)
    setCatchUp({
      priorIds,
      targetIds: [episode.id],
      onlyLabel: 'Only this episode',
      saveOnly: () => saveEpisode(episode, true),
    })
  }

  function handleSeason(seasonNumber: number, seasonEpisodes: Episode[], watched: boolean) {
    const ids = seasonEpisodes
      .filter((episode) => !watched || hasAired(episode.air_date, today))
      .map((episode) => episode.id)
    const firstNumber = Math.min(...seasonEpisodes.map((episode) => episode.episode_number))
    const priorIds = watched ? priorTo(seasonNumber, firstNumber) : []
    if (priorIds.length === 0) {
      saveSeason(seasonNumber, ids, watched)
      return
    }
    setCatchUp({
      priorIds,
      targetIds: ids,
      onlyLabel: `Only season ${seasonNumber}`,
      saveOnly: () => saveSeason(seasonNumber, ids, true),
    })
  }

  function handleCatchUp({ priorIds, targetIds }: CatchUp) {
    const ids = [...priorIds, ...targetIds]
    save({ ids, watched: true }, `${ids.length} episodes watched.`, () =>
      setEpisodesWatched(show.id, ids),
    )
  }

  function handleRefresh() {
    setOptionsOpen(false)
    startRefresh(async () => {
      try {
        await refreshShowFromTmdb(show.id, show.tmdb_id)
        toast({ message: `${show.name} refreshed.` })
      } catch (error) {
        console.error(error)
        toast({ message: `Couldn’t refresh ${show.name}. Try again in a moment.` })
      }
    })
  }

  return (
    <main>
      <ShowHeader
        tmdbId={show.tmdb_id}
        name={show.name}
        posterPath={show.poster_path}
        backdropPath={show.backdrop_path}
        rating={show.vote_count ? show.vote_average : null}
        year={show.first_air_date?.slice(0, 4)}
        genres={show.genres}
        action={
          <button
            type="button"
            aria-label="Show options"
            onClick={() => setOptionsOpen(true)}
            className="pressable flex size-11 items-center justify-center rounded-full bg-canvas/70 text-primary backdrop-blur-md"
          >
            <MoreIcon />
          </button>
        }
      />

      <div className="flex flex-col gap-5 px-5 pt-5">
        <NextUpCard
          nextUp={nextUp}
          today={today}
          tmdbStatus={show.status}
          onMark={(episode) => handleEpisode(episode, true)}
          onOpen={(episode) => setOpenEpisodeId(episode.id)}
        />

        <div className="flex gap-2.5">
          <label className="relative flex min-w-0 flex-1 items-center">
            <span className="sr-only">Status</span>
            <select
              value={status}
              onChange={(event) => changeStatus(event.target.value as WatchStatus)}
              className="min-h-12 w-full appearance-none rounded-2xl bg-surface-strong pr-10 pl-4 text-base text-primary"
            >
              {WATCH_STATUS_OPTIONS.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <DownIcon size={16} className="pointer-events-none absolute right-4 text-muted" />
          </label>
          <button
            type="button"
            aria-pressed={isFavourite}
            aria-label="Favourite"
            onClick={toggleFavourite}
            className={`pressable flex size-12 shrink-0 items-center justify-center rounded-2xl bg-surface-strong ${
              isFavourite ? 'text-gold' : 'text-secondary'
            }`}
          >
            <StarIcon filled={isFavourite} />
          </button>
        </div>

        {show.overview ? <Overview text={show.overview} /> : null}

        <div>
          <p className="text-sm text-secondary">
            {watchedCount} of {regular.length} episodes watched
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-gold"
              style={{
                width: `${regular.length > 0 ? (watchedCount / regular.length) * 100 : 0}%`,
              }}
            />
          </div>
        </div>

        {isRefreshing ? (
          <p role="status" className="text-sm text-secondary">
            Refreshing episodes
          </p>
        ) : null}

        <SeasonList
          episodes={episodes}
          watchedIds={watchedIds}
          today={today}
          currentSeason={nextUp.kind === 'caught-up' ? null : nextUp.episode.season_number}
          onToggleEpisode={handleEpisode}
          onToggleSeason={handleSeason}
          onOpenEpisode={(episode) => setOpenEpisodeId(episode.id)}
        />
      </div>

      <EpisodeSheet
        episode={openEpisode}
        watched={openEpisode !== null && watchedIds.has(openEpisode.id)}
        today={today}
        onClose={() => setOpenEpisodeId(null)}
        onToggle={(episode, watched) => {
          setOpenEpisodeId(null)
          handleEpisode(episode, watched)
        }}
      />
      <CatchUpSheet
        catchUp={catchUp}
        onClose={() => setCatchUp(null)}
        onMarkAll={handleCatchUp}
      />
      <Sheet open={optionsOpen} onClose={() => setOptionsOpen(false)} title={show.name}>
        <SheetAction icon={<RefreshIcon />} onClick={handleRefresh} disabled={isRefreshing}>
          Refresh episodes
        </SheetAction>
        <RemoveShow
          key={String(optionsOpen)}
          showId={show.id}
          name={show.name}
          onRemoved={() => router.replace('/library')}
        />
      </Sheet>
    </main>
  )
}
