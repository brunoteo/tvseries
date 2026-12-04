'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { DownIcon, MoreIcon, SearchIcon, StarIcon } from '../ui/icons'
import { Poster } from '../ui/poster'
import { RemoveShow } from '../ui/remove-show'
import { Sheet, SheetAction } from '../ui/sheet'
import { PosterTransition, ShowLink } from '../ui/show-link'
import { useShowActions } from '../ui/use-show-actions'
import { WATCH_STATUS_LABEL, WATCH_STATUS_OPTIONS, statusChipClass } from '../ui/watch-status'
import {
  countByFilter,
  filterAndSort,
  isLibrarySort,
  isLibraryTab,
  type LibrarySort,
  type LibraryTab,
} from '@/lib/library/library-view'
import type { ShowWithProgress } from '@/lib/library/list-shows'

const TABS: { value: LibraryTab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan' },
  { value: 'completed', label: 'Completed' },
  { value: 'dropped', label: 'Dropped' },
  { value: 'favourite', label: 'Favourites' },
]

const SORTS: { value: LibrarySort; label: string }[] = [
  { value: 'added', label: 'Recently added' },
  { value: 'name', label: 'Name' },
  { value: 'progress', label: 'Progress' },
  { value: 'rating', label: 'Rating' },
]

/** Keeps the view in the URL, so coming back from a show finds it as it was. */
function setParam(name: string, value: string, defaultValue: string) {
  const next = new URLSearchParams(window.location.search)
  if (value === defaultValue) next.delete(name)
  else next.set(name, value)
  const query = next.toString()
  window.history.replaceState(null, '', query ? `/library?${query}` : '/library')
}

export function LibraryView({ items }: { items: ShowWithProgress[] }) {
  const params = useSearchParams()
  const status = params.get('status')
  const sortParam = params.get('sort')
  const tab = isLibraryTab(status) ? status : 'all'
  const sort = isLibrarySort(sortParam) ? sortParam : 'added'
  // Local, not read back from the URL: URL updates lag behind typing.
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [openShowId, setOpenShowId] = useState<string | null>(null)

  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-4 rounded-3xl bg-surface-strong p-5">
        <p className="text-base text-secondary">Your library is empty. Add the shows you follow.</p>
        <Link
          href="/search"
          className="pressable flex min-h-12 items-center justify-center rounded-2xl bg-gold font-semibold text-ink"
        >
          Find a show
        </Link>
      </div>
    )
  }

  const counts = countByFilter(items)
  const visible = filterAndSort(items, { filter: tab, query, sort })
  const openItem = items.find(({ show }) => show.id === openShowId)

  return (
    <>
      <div className="flex gap-2.5">
        <label className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-2xl bg-surface-strong px-3.5 text-muted">
          <SearchIcon size={18} className="shrink-0" />
          <span className="sr-only">Search your library</span>
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setParam('q', event.target.value, '')
            }}
            placeholder="Search your library"
            enterKeyHint="search"
            className="w-full bg-transparent text-base text-primary outline-none placeholder:text-muted"
          />
        </label>
        <label className="relative flex shrink-0 items-center">
          <span className="sr-only">Sort by</span>
          <select
            value={sort}
            onChange={(event) => setParam('sort', event.target.value, 'added')}
            className="min-h-12 w-32 appearance-none truncate rounded-2xl bg-surface-strong pr-8 pl-3.5 text-base text-secondary"
          >
            {SORTS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <DownIcon size={14} className="pointer-events-none absolute right-3 text-muted" />
        </label>
      </div>

      <div
        role="group"
        aria-label="Filter by status"
        className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto scroll-px-5 px-5"
      >
        {TABS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => setParam('status', value, 'all')}
            className={`pressable min-h-11 shrink-0 rounded-full px-4 text-sm whitespace-nowrap ${
              tab === value ? 'bg-gold font-semibold text-ink' : 'bg-surface-strong text-secondary'
            }`}
          >
            {label} <span className="tabular-nums opacity-75">{counts[value]}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="py-6 text-base text-secondary">
          {query ? `No shows match “${query}”.` : 'No shows with this status yet.'}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-5">
          {visible.map((item) => (
            <LibraryCard
              key={item.show.id}
              item={item}
              showRating={sort === 'rating'}
              onOpenOptions={() => setOpenShowId(item.show.id)}
            />
          ))}
        </ul>
      )}

      <Sheet
        open={openItem !== undefined}
        onClose={() => setOpenShowId(null)}
        title={openItem?.show.name ?? ''}
      >
        {openItem ? (
          <ShowOptions
            key={openItem.show.id}
            item={openItem}
            onDone={() => setOpenShowId(null)}
          />
        ) : null}
      </Sheet>
    </>
  )
}

function LibraryCard({
  item: { show, progress },
  showRating,
  onOpenOptions,
}: {
  item: ShowWithProgress
  showRating: boolean
  onOpenOptions: () => void
}) {
  const percent = progress.total > 0 ? Math.round((progress.watched / progress.total) * 100) : 0

  return (
    <li>
      <ShowLink
        show={{ tmdbId: show.tmdb_id, name: show.name, posterPath: show.poster_path }}
        aria-label={`${show.name}, ${WATCH_STATUS_LABEL[show.watch_status]}`}
        className="block"
      >
        <div className="relative">
          <PosterTransition tmdbId={show.tmdb_id}>
            <Poster
              path={show.poster_path}
              sizes="(max-width: 448px) 50vw, 224px"
              className="rounded-2xl"
            />
          </PosterTransition>
          <span
            className={`absolute top-2 left-2 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm ${statusChipClass(show.watch_status)}`}
          >
            {WATCH_STATUS_LABEL[show.watch_status]}
          </span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/15">
          <div className="h-full bg-gold" style={{ width: `${percent}%` }} />
        </div>
      </ShowLink>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1 pt-2">
          <p className="line-clamp-2 text-base leading-snug font-medium">{show.name}</p>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            {show.is_favourite ? (
              <StarIcon filled size={14} className="text-gold" aria-hidden={false} aria-label="Favourite" role="img" />
            ) : null}
            {showRating
              ? show.vote_count
                ? `Rated ${show.vote_average?.toFixed(1)}`
                : 'Not rated'
              : `${progress.watched} of ${progress.total}`}
          </p>
        </div>
        <button
          type="button"
          aria-label={`Options for ${show.name}`}
          onClick={onOpenOptions}
          className="pressable -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-secondary"
        >
          <MoreIcon />
        </button>
      </div>
    </li>
  )
}

function ShowOptions({ item: { show }, onDone }: { item: ShowWithProgress; onDone: () => void }) {
  const { status, isFavourite, changeStatus, toggleFavourite } = useShowActions(show)

  return (
    <>
      <fieldset className="py-2">
        <legend className="sr-only">Status</legend>
        <div className="grid grid-cols-2 gap-2">
          {WATCH_STATUS_OPTIONS.map(({ value, label }) => (
            <label
              key={value}
              className={`pressable flex min-h-12 items-center justify-center rounded-2xl text-sm ${
                status === value ? 'bg-gold font-semibold text-ink' : 'bg-surface-strong text-secondary'
              }`}
            >
              <input
                type="radio"
                name="status"
                value={value}
                checked={status === value}
                onChange={() => changeStatus(value)}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <SheetAction
        icon={<StarIcon filled={isFavourite} className={isFavourite ? 'text-gold' : undefined} />}
        onClick={toggleFavourite}
      >
        {isFavourite ? 'Remove from favourites' : 'Add to favourites'}
      </SheetAction>
      <RemoveShow showId={show.id} name={show.name} onRemoved={onDone} />
    </>
  )
}
