'use client'

import { useEffect } from 'react'

export function CatchUpModal({
  priorCount,
  onMarkPrevious,
  onJustThisOne,
  onDismiss,
}: {
  priorCount: number
  onMarkPrevious: () => void
  onJustThisOne: () => void
  onDismiss: () => void
}) {
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onDismiss()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onDismiss])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onDismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-border bg-overlay p-5 shadow-lg"
      >
        <p className="text-[15px] text-primary">
          {priorCount === 1
            ? "1 earlier episode isn't marked watched."
            : `${priorCount} earlier episodes aren't marked watched.`}{' '}
          Catch up on {priorCount === 1 ? 'it' : 'those'} too?
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={onMarkPrevious}
            className="rounded-full px-4 py-2 text-[13px] font-semibold text-ink transition active:scale-[0.97]"
            style={{ background: '#e7b768' }}
          >
            Mark previous too
          </button>
          <button
            type="button"
            onClick={onJustThisOne}
            className="rounded-full border border-border-soft px-4 py-2 text-[13px] text-secondary transition hover:bg-white/[0.03] active:scale-[0.97]"
          >
            No, just this one
          </button>
        </div>
      </div>
    </div>
  )
}
