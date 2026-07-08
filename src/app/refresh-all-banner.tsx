'use client'

import { useEffect, useState } from 'react'
import { useRefreshAll } from './refresh-all-context'

const AUTO_DISMISS_MS = 5000

export function RefreshAllBanner() {
  const { status, total, completed, errors, dismiss } = useRefreshAll()
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (status !== 'done') return
    const timer = setTimeout(dismiss, AUTO_DISMISS_MS)
    return () => clearTimeout(timer)
  }, [status, dismiss])

  if (status === 'idle') return null

  return (
    <div className="fixed inset-x-0 bottom-24 z-50 mx-auto w-full max-w-md px-6">
      <div className="rounded-[13px] border border-border bg-surface-strong px-4 py-3 shadow-lg">
        {status === 'running' ? (
          <p className="text-sm text-primary">
            Refreshing {completed}/{total} shows…
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-primary">
                {completed}/{total} refreshed
                {errors.length > 0 ? ` · ${errors.length} failed` : ''}
              </p>
              <button
                type="button"
                onClick={dismiss}
                aria-label="Dismiss"
                className="text-xs text-muted"
              >
                Dismiss
              </button>
            </div>
            {errors.length > 0 ? (
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                className="text-left text-xs text-muted underline"
              >
                {expanded ? 'Hide details' : 'Show details'}
              </button>
            ) : null}
            {expanded ? (
              <ul className="mt-1 flex flex-col gap-0.5 text-xs text-faint">
                {errors.map((error) => (
                  <li key={error.name}>
                    {error.name}: {error.message}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
