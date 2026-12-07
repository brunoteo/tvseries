import type { ContinueWatchingItem } from '@/lib/library/continue-watching'

export interface QueueItem extends ContinueWatchingItem {
  /** More episodes are left, but which one comes next arrives with the save. */
  saving?: boolean
}

/**
 * The queue as it will look once `showId`'s next episode is saved as watched:
 * the card moves to the following episode, or leaves when none is left.
 */
export function advanceQueue(items: QueueItem[], showId: string): QueueItem[] {
  return items.flatMap((item) => {
    if (item.show.id !== showId) return [item]
    const remaining = item.remaining - 1
    if (item.followingEpisode) {
      return [{ ...item, nextEpisode: item.followingEpisode, followingEpisode: null, remaining }]
    }
    return remaining > 0 ? [{ ...item, remaining, saving: true }] : []
  })
}
