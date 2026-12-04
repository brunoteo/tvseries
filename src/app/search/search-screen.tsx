'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { clearSearches, rememberSearch, useRecentSearches } from './recent-searches'
import { attempt } from '../action-result'
import { addToLibrary } from '../actions'
import { CheckIcon, ClockIcon, CloseIcon, PlusIcon, SearchIcon } from '../ui/icons'
import { Poster } from '../ui/poster'
import { PosterTransition, ShowLink } from '../ui/show-link'
import { useToast } from '../ui/toast'
import type { SearchResultItem } from '@/lib/library/search-results'

const DEBOUNCE_MS = 300

type SearchState =
  | { kind: 'idle' }
  | { kind: 'failed'; query: string }
  | { kind: 'done'; query: string; results: SearchResultItem[] }

export function SearchScreen({
  initialQuery,
  trending,
}: {
  initialQuery: string
  trending: SearchResultItem[]
}) {
  const [query, setQuery] = useState(initialQuery)
  const [search, setSearch] = useState<SearchState>({ kind: 'idle' })
  const [attemptCount, setAttemptCount] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const recent = useRecentSearches()
  const trimmed = query.trim()

  useEffect(() => {
    // In the URL, so coming back from a show finds the same results.
    window.history.replaceState(null, '', trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search')
    if (!trimmed) return

    const controller = new AbortController()
    const timeout = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(`Search failed: ${response.status}`)
        const { results }: { results: SearchResultItem[] } = await response.json()
        setSearch({ kind: 'done', query: trimmed, results })
      } catch (error) {
        if (controller.signal.aborted) return
        console.error(error)
        setSearch({ kind: 'failed', query: trimmed })
      }
    }, DEBOUNCE_MS)

    return () => {
      clearTimeout(timeout)
      controller.abort()
    }
  }, [trimmed, attemptCount])

  const isCurrent = search.kind !== 'idle' && search.query === trimmed

  return (
    <div className="flex flex-col gap-6">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          rememberSearch(query)
          inputRef.current?.blur()
        }}
        className="flex min-h-13 items-center gap-2.5 rounded-2xl bg-surface-strong pl-4 text-muted"
      >
        <SearchIcon size={18} className="shrink-0" />
        <input
          ref={inputRef}
          type="search"
          aria-label="Search TV shows"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search TV shows"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-base text-primary outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('')
              inputRef.current?.focus()
            }}
            className="flex size-12 shrink-0 items-center justify-center text-secondary"
          >
            <CloseIcon size={18} />
          </button>
        ) : (
          <span className="w-4" />
        )}
      </form>

      {trimmed ? (
        <div role="status" className="contents">
          {!isCurrent ? <p className="text-base text-secondary">Searching</p> : null}
          {isCurrent && search.kind === 'failed' ? (
            <div className="flex flex-col items-start gap-2">
              <p className="text-base text-secondary">
                Search didn’t work. Check your connection.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch({ kind: 'idle' })
                  setAttemptCount((count) => count + 1)
                }}
                className="-ml-2 min-h-11 px-2 text-base text-gold"
              >
                Try again
              </button>
            </div>
          ) : null}
          {isCurrent && search.kind === 'done' && search.results.length === 0 ? (
            <p className="text-base text-secondary">
              No shows found for “{trimmed}”. Try the original title.
            </p>
          ) : null}
        </div>
      ) : null}

      {trimmed && search.kind === 'done' ? (
        <ResultList results={search.results} onChoose={() => rememberSearch(search.query)} />
      ) : null}

      {!trimmed && recent.length > 0 ? (
        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent searches</h2>
            <button
              type="button"
              onClick={clearSearches}
              className="-mr-2 min-h-11 px-2 text-sm text-gold"
            >
              Clear
            </button>
          </div>
          <ul>
            {recent.map((item) => (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => setQuery(item)}
                  className="flex min-h-12 w-full items-center gap-3 text-left text-base text-secondary"
                >
                  <ClockIcon size={18} className="shrink-0 text-muted" />
                  <span className="truncate">{item}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!trimmed && trending.length > 0 ? (
        <section>
          <h2 className="pb-1 text-lg font-semibold">Popular this week</h2>
          <ResultList results={trending} />
        </section>
      ) : null}
    </div>
  )
}

function ResultList({
  results,
  onChoose,
}: {
  results: SearchResultItem[]
  onChoose?: () => void
}) {
  return (
    <ul>
      {results.map((result) => (
        <ResultRow key={result.tmdbId} result={result} onChoose={onChoose} />
      ))}
    </ul>
  )
}

function ResultRow({ result, onChoose }: { result: SearchResultItem; onChoose?: () => void }) {
  const toast = useToast()
  const [isPending, startTransition] = useTransition()
  const [added, setAdded] = useState(false)
  const inLibrary = result.inLibrary || added
  const { tmdbId, name, posterPath } = result

  function handleAdd() {
    onChoose?.()
    startTransition(async () => {
      const outcome = await attempt(() => addToLibrary(tmdbId))
      if (outcome.ok) setAdded(true)
      toast({
        message: outcome.ok
          ? `${name} added to your plan.`
          : `Couldn’t add ${name}. Check your connection and try again.`,
      })
    })
  }

  return (
    <li className="flex items-center gap-1 border-b border-border-soft last:border-b-0">
      <div className="min-w-0 flex-1" onClick={onChoose}>
        <ShowLink show={{ tmdbId, name, posterPath }} className="flex items-center gap-3.5 py-3">
          <PosterTransition tmdbId={tmdbId}>
            <Poster path={posterPath} sizes="60px" className="w-15 shrink-0 rounded-lg" />
          </PosterTransition>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-base leading-snug font-medium">{name}</span>
            <span className="block text-sm text-muted">
              {result.firstAirDate?.slice(0, 4) ?? 'No date yet'}
            </span>
            {result.overview ? (
              <span className="mt-0.5 line-clamp-2 text-sm text-secondary">{result.overview}</span>
            ) : null}
          </span>
        </ShowLink>
      </div>
      {inLibrary ? (
        <span className="flex size-12 shrink-0 items-center justify-center text-gold">
          <CheckIcon />
          <span className="sr-only">In your library</span>
        </span>
      ) : (
        <button
          type="button"
          aria-label={`Add ${name}`}
          disabled={isPending}
          onClick={handleAdd}
          className="pressable flex size-12 shrink-0 items-center justify-center"
        >
          <span
            className={`flex size-10 items-center justify-center rounded-full bg-gold text-ink ${
              isPending ? 'animate-pulse' : ''
            }`}
          >
            <PlusIcon />
          </span>
        </button>
      )}
    </li>
  )
}
