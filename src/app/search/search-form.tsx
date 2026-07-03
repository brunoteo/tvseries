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
    <div className="mx-auto max-w-4xl p-6">
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search TV shows…"
        autoFocus
        className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-neutral-100 outline-none focus:border-neutral-500"
      />

      {loading ? <p className="mt-4 text-neutral-400">Searching…</p> : null}
      {error ? <p className="mt-4 text-red-400">{error}</p> : null}

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {results.map((result) => {
          const alreadyAdded = result.inLibrary || addedIds.has(result.tmdbId)
          const posterUrl = tmdbImageUrl(result.posterPath)

          return (
            <div
              key={result.tmdbId}
              className="flex flex-col overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900"
            >
              <div className="relative aspect-[2/3] bg-neutral-800">
                {posterUrl ? (
                  <Image
                    src={posterUrl}
                    alt={result.name}
                    fill
                    sizes="(max-width: 640px) 50vw, 25vw"
                    className="object-cover"
                  />
                ) : null}
              </div>
              <div className="flex flex-1 flex-col gap-2 p-3">
                <p className="text-sm font-medium text-neutral-100">
                  {result.name}
                </p>
                <p className="text-xs text-neutral-400">
                  {result.firstAirDate?.slice(0, 4) ?? 'Unknown year'}
                </p>
                {alreadyAdded ? (
                  <Link
                    href={`/show/${result.tmdbId}`}
                    className="mt-auto rounded-md border border-neutral-700 px-3 py-1.5 text-center text-sm text-neutral-100 hover:bg-neutral-800"
                  >
                    View in library
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={isPending && addingId === result.tmdbId}
                    onClick={() => handleAdd(result.tmdbId)}
                    className="mt-auto rounded-md border border-neutral-700 px-3 py-1.5 text-sm text-neutral-100 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isPending && addingId === result.tmdbId ? 'Adding…' : 'Add'}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
