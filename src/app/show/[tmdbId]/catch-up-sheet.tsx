'use client'

import { useState } from 'react'
import { Sheet } from '../../ui/sheet'

export interface CatchUp {
  priorIds: string[]
  targetIds: string[]
  onlyLabel: string
  saveOnly: () => void
}

export function CatchUpSheet({
  catchUp,
  onClose,
  onMarkAll,
}: {
  catchUp: CatchUp | null
  onClose: () => void
  onMarkAll: (catchUp: CatchUp) => void
}) {
  // Keeps the content on screen while the sheet slides out.
  const [shown, setShown] = useState(catchUp)
  if (catchUp && shown !== catchUp) setShown(catchUp)

  const prior = shown?.priorIds.length ?? 0
  const total = prior + (shown?.targetIds.length ?? 0)

  function choose(action: (catchUp: CatchUp) => void) {
    if (!catchUp) return
    onClose()
    action(catchUp)
  }

  return (
    <Sheet open={catchUp !== null} onClose={onClose} title="Mark earlier episodes too?">
      <p className="pb-5 text-base text-secondary">
        {prior === 1
          ? '1 earlier episode isn’t marked watched.'
          : `${prior} earlier episodes aren’t marked watched.`}
      </p>
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => choose(onMarkAll)}
          className="pressable min-h-13 rounded-2xl bg-gold text-base font-semibold text-ink"
        >
          Mark all {total} watched
        </button>
        <button
          type="button"
          onClick={() => choose((current) => current.saveOnly())}
          className="pressable min-h-13 rounded-2xl border border-border text-base"
        >
          {shown?.onlyLabel}
        </button>
      </div>
    </Sheet>
  )
}
