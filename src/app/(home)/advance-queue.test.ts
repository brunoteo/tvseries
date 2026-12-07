import { describe, expect, it } from 'vitest'
import { advanceQueue, type QueueItem } from './advance-queue'
import type { Episode, Show } from '@/lib/library/types'

const episode = (id: string) => ({ id }) as Episode
const item = (
  showId: string,
  next: string,
  following: string | null,
  remaining: number,
): QueueItem => ({
  show: { id: showId } as Show,
  nextEpisode: episode(next),
  followingEpisode: following ? episode(following) : null,
  remaining,
})

describe('advanceQueue', () => {
  it('moves the marked show to its following episode and leaves the others alone', () => {
    const other = item('b', 'b1', 'b2', 5)
    const result = advanceQueue([item('a', 'a1', 'a2', 3), other], 'a')

    expect(result[0].nextEpisode.id).toBe('a2')
    expect(result[0].followingEpisode).toBeNull()
    expect(result[0].remaining).toBe(2)
    expect(result[0].saving).toBeUndefined()
    expect(result[1]).toBe(other)
  })

  it('drops the show when its last aired episode is marked', () => {
    expect(advanceQueue([item('a', 'a1', null, 1)], 'a')).toEqual([])
  })

  it('keeps the card as saving when more are left but the next one is not known yet', () => {
    const [result] = advanceQueue(advanceQueue([item('a', 'a1', 'a2', 3)], 'a'), 'a')

    expect(result.nextEpisode.id).toBe('a2')
    expect(result.remaining).toBe(1)
    expect(result.saving).toBe(true)
  })
})
