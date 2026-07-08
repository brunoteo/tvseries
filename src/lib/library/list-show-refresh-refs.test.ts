import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { listShowRefreshRefs } from './list-show-refresh-refs'
import type { NewShowInput } from './types'

const sampleShow: NewShowInput = {
  tmdbId: 900,
  name: 'Refresh Ref Show A',
  overview: null,
  posterPath: null,
  backdropPath: null,
  status: 'Ended',
  firstAirDate: '2020-01-01',
  genres: [],
  episodes: [
    {
      tmdbEpisodeId: 1,
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'S1E1',
      overview: null,
      airDate: '2020-01-01',
      stillPath: null,
      runtime: 30,
    },
  ],
}

describe('listShowRefreshRefs', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns id, tmdbId, and name for every show regardless of watch status', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const added = await addShow(testUser.supabase, sampleShow)

    const result = await listShowRefreshRefs(testUser.supabase)

    expect(result).toEqual([
      { id: added.id, tmdbId: 900, name: 'Refresh Ref Show A' },
    ])
  })

  it('does not return another user\'s shows', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanup = async () => {
      await ownerA.cleanup()
      await ownerB.cleanup()
    }

    await addShow(ownerA.supabase, { ...sampleShow, tmdbId: 901 })

    const result = await listShowRefreshRefs(ownerB.supabase)

    expect(result).toHaveLength(0)
  })
})
