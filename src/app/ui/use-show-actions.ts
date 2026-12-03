'use client'

import { useOptimistic, useTransition } from 'react'
import { attempt } from '../action-result'
import { updateFavourite, updateStatus } from '../actions'
import { SAVE_FAILED, useToast } from './toast'
import type { Show, WatchStatus } from '@/lib/library/types'

/** Status and favourite, shown at once and rolled back if saving fails. */
export function useShowActions(show: Show) {
  const toast = useToast()
  const [, startTransition] = useTransition()
  const [status, setOptimisticStatus] = useOptimistic(show.watch_status)
  const [isFavourite, setOptimisticFavourite] = useOptimistic(show.is_favourite)

  function changeStatus(next: WatchStatus) {
    startTransition(async () => {
      setOptimisticStatus(next)
      const result = await attempt(() => updateStatus(show.id, next))
      if (!result.ok) toast({ message: SAVE_FAILED })
    })
  }

  function toggleFavourite() {
    const next = !isFavourite
    startTransition(async () => {
      setOptimisticFavourite(next)
      const result = await attempt(() => updateFavourite(show.id, next))
      if (!result.ok) toast({ message: SAVE_FAILED })
    })
  }

  return { status, isFavourite, changeStatus, toggleFavourite }
}
