'use client'

import { useEffect, useState } from 'react'
import { useRefreshAll } from './refresh-all-context'

const AUTO_DISMISS_MS = 5000

export function RefreshAllBanner() {
  const { status, total, completed, errors, dismiss } = useRefreshAll()
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    // Failures stay until read.
    if (status !== 'done' || errors.length > 0) return
    const timer = setTimeout(dismiss, AUTO_DISMISS_MS)
    return () => clearTimeout(timer)
  }, [status, errors.length, dismiss])

  if (status === 'idle') return null

  const refreshed = completed - errors.length

  return (
    <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-50 mx-auto w-full max-w-md px-4">
      <div className="rounded-2xl border border-border bg-overlay px-4 py-2 text-sm">
        {status === 'running' ? (
          <p role="status" className="py-2">
            Refreshing {completed} of {total} shows
          </p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <p role="status">
                {errors.length > 0
                  ? `${refreshed} of ${total} refreshed, ${errors.length} failed`
                  : `${total} shows refreshed`}
              </p>
              <button type="button" onClick={dismiss} className="min-h-11 px-2 text-secondary">
                Close
              </button>
            </div>
            {errors.length > 0 ? (
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setExpanded((value) => !value)}
                className="min-h-11 text-secondary underline"
              >
                {expanded ? 'Hide details' : 'Show details'}
              </button>
            ) : null}
            {expanded ? (
              <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto pb-2 text-muted">
                {errors.map((error) => (
                  <li key={error.name}>
                    {error.name}: {error.message}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}
