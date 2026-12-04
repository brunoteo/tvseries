'use client'

import { useOptimistic, useTransition } from 'react'
import { attempt } from '../action-result'
import { setEpisodeWatched } from '../actions'
import { Poster } from '../ui/poster'
import { ShowLink } from '../ui/show-link'
import { SwipeRow } from '../ui/swipe-row'
import { SAVE_FAILED, useToast } from '../ui/toast'
import { WatchedToggle } from '../ui/watched-toggle'
import type { CalendarItem } from '@/lib/library/calendar'

export function CalendarRow({
  item: { show, episode, watched: savedWatched },
  when,
  canMark,
}: {
  item: CalendarItem
  when?: string
  canMark: boolean
}) {
  const toast = useToast()
  const [, startTransition] = useTransition()
  const [watched, setOptimisticWatched] = useOptimistic(savedWatched)
  const code = `S${episode.season_number} E${episode.episode_number}`

  function handleChange(next: boolean) {
    startTransition(async () => {
      setOptimisticWatched(next)
      const result = await attempt(() => setEpisodeWatched(episode.id, next))
      toast(
        result.ok
          ? { message: `${show.name} ${code} ${next ? 'watched' : 'unmarked'}.`, undo: result.data }
          : { message: SAVE_FAILED },
      )
    })
  }

  return (
    <SwipeRow
      // The saved value, not the optimistic one: it changes once the swipe has settled.
      enabled={canMark && !savedWatched}
      onSwipe={() => {
        if (!watched) handleChange(true)
      }}
      className="flex items-center gap-1"
    >
      <ShowLink
        show={{ tmdbId: show.tmdb_id, name: show.name, posterPath: show.poster_path }}
        className="flex min-w-0 flex-1 items-center gap-3.5 py-2.5"
      >
        <Poster path={show.poster_path} sizes="44px" className="w-11 shrink-0 rounded-lg" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium">{show.name}</span>
          <span className="block truncate text-sm text-secondary">
            {code}
            {episode.name ? ` ${episode.name}` : ''}
          </span>
          {when ? <span className="block text-sm text-muted">{when}</span> : null}
        </span>
      </ShowLink>
      {canMark ? (
        <WatchedToggle
          label={`${show.name} ${code} watched`}
          watched={watched}
          onChange={handleChange}
        />
      ) : null}
    </SwipeRow>
  )
}
