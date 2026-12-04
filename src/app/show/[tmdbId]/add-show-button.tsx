'use client'

import { useTransition } from 'react'
import { attempt } from '../../action-result'
import { addToLibrary } from '../../actions'
import { PlusIcon } from '../../ui/icons'
import { useToast } from '../../ui/toast'

export function AddShowButton({ tmdbId, name }: { tmdbId: number; name: string }) {
  const toast = useToast()
  const [isPending, startTransition] = useTransition()

  function handleAdd() {
    startTransition(async () => {
      const result = await attempt(() => addToLibrary(tmdbId))
      toast({
        message: result.ok
          ? `${name} added to your plan.`
          : `Couldn’t add ${name}. Check your connection and try again.`,
      })
    })
  }

  return (
    <button
      type="button"
      onClick={handleAdd}
      disabled={isPending}
      className="pressable flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gold text-base font-semibold text-ink disabled:opacity-60"
    >
      <PlusIcon />
      {isPending ? 'Adding' : 'Add to library'}
    </button>
  )
}
