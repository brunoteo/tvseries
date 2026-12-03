'use client'

import { useEffect } from 'react'

export default function ErrorScreen({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <main className="page flex flex-1 flex-col justify-center gap-4">
      <h1 className="font-serif text-4xl">This screen didn’t load</h1>
      <p className="text-base text-secondary">
        The library or TMDB didn’t answer. Check your connection and try again.
      </p>
      <button
        type="button"
        onClick={() => unstable_retry()}
        className="pressable min-h-13 rounded-2xl bg-gold text-base font-semibold text-ink"
      >
        Try again
      </button>
    </main>
  )
}
