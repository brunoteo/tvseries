'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState, useTransition } from 'react'
import { addShowToLibrary } from './actions'
import { tmdbImageUrl } from '@/lib/tmdb/image'
import type { SearchResultItem } from '@/app/api/search/route'

const DEBOUNCE_MS = 350

export function SearchForm() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResultItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [addedIds, setAddedIds] = useState<Set<number>>(new Set())
  const [addingId, setAddingId] = useState<number | null>(null)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResults([])
      setError(null)
      setLoading(false)
      return
    }

    setLoading(true)
    const controller = new AbortController()

    const timeoutId = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error(`Search failed: ${res.status}`)
        const data: { results: SearchResultItem[] } = await res.json()
        setResults(data.results)
        setError(null)
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError('Search failed. Try again.')
        }
      } finally {
        setLoading(false)
      }
    }, DEBOUNCE_MS)

    return () => {
      clearTimeout(timeoutId)
      controller.abort()
    }
  }, [query])

  function handleAdd(tmdbId: number) {
    setAddingId(tmdbId)
    startTransition(async () => {
      try {
        await addShowToLibrary(tmdbId)
        setAddedIds((prev) => new Set(prev).add(tmdbId))
      } catch {
        setError('Failed to add show. Try again.')
      } finally {
        setAddingId(null)
      }
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2.5 rounded-2xl border border-border bg-surface-strong px-4 py-3.5 transition-shadow focus-within:ring-2 focus-within:ring-gold/40">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8f8a80" strokeWidth="1.8">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search TV shows…"
          autoFocus
          className="w-full bg-transparent text-[15px] text-primary outline-none placeholder:text-muted"
        />
      </div>

      {loading ? <p className="text-sm text-muted">Searching…</p> : null}
      {error ? <p className="text-sm text-red-400">{error}</p> : null}

      {results.length > 0 ? (
        <div>
          <h2 className="mb-1 text-xs tracking-[0.14em] text-muted uppercase">Results</h2>
          <div className="flex flex-col">
            {results.map((result) => {
              const alreadyAdded = result.inLibrary || addedIds.has(result.tmdbId)
              const posterUrl = tmdbImageUrl(result.posterPath)

              return (
                <div
                  key={result.tmdbId}
                  className="flex gap-3.5 border-b border-border-soft py-3 transition-colors last:border-b-0 hover:bg-white/[0.02]"
                >
                  <div className="poster-fallback relative h-[93px] w-[62px] shrink-0 overflow-hidden rounded-[11px]">
                    {posterUrl ? (
                      <Image
                        src={posterUrl}
                        alt={result.name}
                        fill
                        sizes="62px"
                        className="object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="flex flex-1 flex-col justify-center gap-2.5">
                    <div>
                      <p className="font-serif text-lg text-primary">{result.name}</p>
                      <p className="text-xs text-muted">
                        {result.firstAirDate?.slice(0, 4) ?? 'Unknown year'}
                      </p>
                    </div>
                    {alreadyAdded ? (
                      <Link
                        href={`/show/${result.tmdbId}`}
                        className="self-start rounded-full border border-border px-4 py-1.5 text-[13px] text-secondary transition active:scale-[0.96] hover:border-gold/40"
                      >
                        In library ✓
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled={isPending && addingId === result.tmdbId}
                        onClick={() => handleAdd(result.tmdbId)}
                        className="self-start rounded-full bg-gold px-4 py-1.5 text-[13px] font-semibold text-ink transition active:scale-[0.96] hover:brightness-110 disabled:opacity-50"
                      >
                        {isPending && addingId === result.tmdbId ? 'Adding…' : '＋ Add'}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}
