'use client'

import Image from 'next/image'
import { createContext, use, useOptimistic, useState, useTransition } from 'react'
import { advanceQueue, type QueueItem } from './advance-queue'
import { inStableOrder } from './stable-order'
import { attempt } from '../action-result'
import { setEpisodeWatched } from '../actions'
import { CheckIcon } from '../ui/icons'
import { Poster } from '../ui/poster'
import { PosterTransition, ShowLink } from '../ui/show-link'
import { SwipeRow } from '../ui/swipe-row'
import { SAVE_FAILED, useToast } from '../ui/toast'
import type { ContinueWatchingItem } from '@/lib/library/continue-watching'
import { tmdbImageUrl } from '@/lib/tmdb/image'

const MarkContext = createContext<(item: QueueItem) => void>(() => {})

/**
 * Marking moves the card on at once; the save and its undo toast follow. If the
 * save fails, the queue goes back to what the server last sent.
 */
function useMarkWatched(items: ContinueWatchingItem[]) {
  const toast = useToast()
  const [, startTransition] = useTransition()
  const [queue, advance] = useOptimistic<QueueItem[], string>(items, advanceQueue)

  function mark({ show, nextEpisode, saving }: QueueItem) {
    if (saving) return
    startTransition(async () => {
      advance(show.id)
      const result = await attempt(() => setEpisodeWatched(nextEpisode.id, true))
      toast(
        result.ok
          ? {
              message: `${show.name} S${nextEpisode.season_number} E${nextEpisode.episode_number} watched.`,
              undo: result.data,
            }
          : { message: SAVE_FAILED },
      )
    })
  }

  return { queue, mark }
}

function leftLabel(remaining: number): string {
  return `${remaining} left`
}

function preview({ show }: ContinueWatchingItem) {
  return { tmdbId: show.tmdb_id, name: show.name, posterPath: show.poster_path }
}

const showKey = (item: QueueItem) => item.show.id

export function WatchQueue({ items }: { items: ContinueWatchingItem[] }) {
  // The server sorts by last watched; reordering on every mark would slide another
  // show under the user's finger. The new order shows on the next visit.
  const [order] = useState(() => items.map(showKey))
  const { queue, mark } = useMarkWatched(items)
  const [first, ...rest] = inStableOrder(queue, showKey, order)

  // The last card can leave at once; the page shows its empty state once the save lands.
  if (!first) return null

  return (
    <MarkContext value={mark}>
      <div className="flex flex-col gap-4">
        <QueueHero key={first.show.id} item={first} />
        {rest.length > 0 ? (
          <ul>
            {rest.map((item) => (
              <QueueRow key={item.show.id} item={item} />
            ))}
          </ul>
        ) : null}
      </div>
    </MarkContext>
  )
}

function QueueHero({ item }: { item: QueueItem }) {
  const { show, nextEpisode, remaining, saving } = item
  const mark = use(MarkContext)
  const imageUrl = tmdbImageUrl(show.backdrop_path ?? show.poster_path, 'w780')

  return (
    <article className="overflow-hidden rounded-3xl bg-surface-strong">
      <ShowLink show={preview(item)} className="block">
        <div className="poster-fallback relative aspect-video">
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt=""
              fill
              sizes="(max-width: 448px) 100vw, 448px"
              loading="eager"
              fetchPriority="high"
              className="object-cover"
            />
          ) : null}
        </div>
        <div className="px-5 pt-4">
          <h2 className="font-serif text-3xl leading-tight">{show.name}</h2>
          <p className="mt-1 text-base text-secondary">
            S{nextEpisode.season_number} E{nextEpisode.episode_number}
            {nextEpisode.name ? ` ${nextEpisode.name}` : ''}
          </p>
          <p className="mt-0.5 text-sm text-muted">
            {nextEpisode.runtime ? `${nextEpisode.runtime} min, ` : ''}
            {leftLabel(remaining)}
          </p>
        </div>
      </ShowLink>
      <div className="p-5 pt-4">
        <button
          type="button"
          onClick={() => mark(item)}
          disabled={saving}
          className="pressable flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gold text-base font-semibold text-ink disabled:opacity-60"
        >
          <CheckIcon />
          {saving ? 'Saving' : 'Mark watched'}
        </button>
      </div>
    </article>
  )
}

function QueueRow({ item }: { item: QueueItem }) {
  const { show, nextEpisode, remaining, saving } = item
  const mark = use(MarkContext)
  const code = `S${nextEpisode.season_number} E${nextEpisode.episode_number}`

  return (
    <SwipeRow enabled={!saving} onSwipe={() => mark(item)} className="flex items-center gap-1">
      <ShowLink show={preview(item)} className="flex min-w-0 flex-1 items-center gap-3.5 py-2.5">
        <PosterTransition tmdbId={show.tmdb_id}>
          <Poster path={show.poster_path} sizes="48px" className="w-12 shrink-0 rounded-lg" />
        </PosterTransition>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium">{show.name}</span>
          <span className="block truncate text-sm text-secondary">
            {code}
            {nextEpisode.name ? ` ${nextEpisode.name}` : ''}
          </span>
          <span className="block text-sm text-muted">{leftLabel(remaining)}</span>
        </span>
      </ShowLink>
      <button
        type="button"
        onClick={() => mark(item)}
        disabled={saving}
        aria-label={`Mark ${show.name} ${code} watched`}
        className="pressable flex size-12 shrink-0 items-center justify-center"
      >
        <span
          className={`flex size-9 items-center justify-center rounded-full border-2 ${
            saving ? 'border-gold bg-gold text-ink' : 'border-white/40 text-secondary'
          }`}
        >
          <CheckIcon size={18} />
        </span>
      </button>
    </SwipeRow>
  )
}
