import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { getRecentlyAired } from './recently-aired'
import type { NewShowInput } from './types'

function isoDaysAgo(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString().slice(0, 10)
}

describe('getRecentlyAired', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns episodes aired within the window, most recent first', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show: NewShowInput = {
      tmdbId: 900,
      name: 'Recently Aired Show',
      overview: null,
      posterPath: null,
      backdropPath: null,
      status: 'Returning Series',
      firstAirDate: '2020-01-01',
      genres: [],
      episodes: [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Five Days Ago',
          overview: null,
          airDate: isoDaysAgo(5),
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 2,
          seasonNumber: 1,
          episodeNumber: 2,
          name: 'One Day Ago',
          overview: null,
          airDate: isoDaysAgo(1),
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 3,
          seasonNumber: 1,
          episodeNumber: 3,
          name: 'Twenty Days Ago',
          overview: null,
          airDate: isoDaysAgo(20),
          stillPath: null,
          runtime: 30,
        },
      ],
    }
    await addShow(testUser.supabase, show)

    const result = await getRecentlyAired(testUser.supabase, 14)

    expect(result.map((item) => item.episode.name)).toEqual([
      'One Day Ago',
      'Five Days Ago',
    ])
    expect(result[0].show.name).toBe('Recently Aired Show')
  })

  it('returns an empty list when nothing aired in the window', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show: NewShowInput = {
      tmdbId: 901,
      name: 'Old Show',
      overview: null,
      posterPath: null,
      backdropPath: null,
      status: 'Ended',
      firstAirDate: '2000-01-01',
      genres: [],
      episodes: [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Ancient Episode',
          overview: null,
          airDate: isoDaysAgo(400),
          stillPath: null,
          runtime: 30,
        },
      ],
    }
    await addShow(testUser.supabase, show)

    const result = await getRecentlyAired(testUser.supabase, 14)

    expect(result).toHaveLength(0)
  })
})
