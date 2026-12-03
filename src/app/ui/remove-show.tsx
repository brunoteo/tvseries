'use client'

import { useState, useTransition } from 'react'
import { attempt } from '../action-result'
import { removeFromLibrary } from '../actions'
import { TrashIcon } from './icons'
import { SheetAction } from './sheet'
import { SAVE_FAILED, useToast } from './toast'

/** Lives inside a sheet; asks in place before deleting. */
export function RemoveShow({
  showId,
  name,
  onRemoved,
}: {
  showId: string
  name: string
  onRemoved: () => void
}) {
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const [isPending, startTransition] = useTransition()

  function handleRemove() {
    startTransition(async () => {
      const result = await attempt(() => removeFromLibrary(showId))
      if (result.ok) onRemoved()
      toast({ message: result.ok ? `${name} removed.` : SAVE_FAILED })
    })
  }

  if (!confirming) {
    return (
      <SheetAction danger icon={<TrashIcon />} onClick={() => setConfirming(true)}>
        Remove from library
      </SheetAction>
    )
  }

  return (
    <div className="flex flex-col gap-3 pt-3">
      <p className="text-base text-secondary">
        Remove {name}? Its watch history is deleted for good.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          autoFocus
          onClick={() => setConfirming(false)}
          className="pressable min-h-12 rounded-2xl border border-border"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={handleRemove}
          className="pressable min-h-12 rounded-2xl bg-danger font-semibold text-ink disabled:opacity-60"
        >
          {isPending ? 'Removing' : 'Remove'}
        </button>
      </div>
    </div>
  )
}
