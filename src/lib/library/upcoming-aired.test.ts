import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { setWatchStatus } from './watch-status'
import { getUpcomingAired } from './upcoming-aired'
import type { NewShowInput } from './types'

function isoDaysFromNow(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function baseShow(overrides: Partial<NewShowInput>): NewShowInput {
  return {
    tmdbId: 1000,
    name: 'Upcoming Show',
    overview: null,
    posterPath: null,
    backdropPath: null,
    status: 'Returning Series',
    firstAirDate: '2020-01-01',
    genres: [],
    episodes: [],
    ...overrides,
  }
}

describe('getUpcomingAired', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns episodes airing within the window, soonest first', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = baseShow({
      tmdbId: 1000,
      episodes: [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Today',
          overview: null,
          airDate: isoDaysFromNow(0),
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 2,
          seasonNumber: 1,
          episodeNumber: 2,
          name: 'In Ten Days',
          overview: null,
          airDate: isoDaysFromNow(10),
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 3,
          seasonNumber: 1,
          episodeNumber: 3,
          name: 'In Three Days',
          overview: null,
          airDate: isoDaysFromNow(3),
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 4,
          seasonNumber: 1,
          episodeNumber: 4,
          name: 'In Twenty Days',
          overview: null,
          airDate: isoDaysFromNow(20),
          stillPath: null,
          runtime: 30,
        },
      ],
    })
    await addShow(testUser.supabase, show)

    const result = await getUpcomingAired(testUser.supabase, 14)

    expect(result.map((item) => item.episode.name)).toEqual([
      'In Three Days',
      'In Ten Days',
    ])
    expect(result[0].show.name).toBe('Upcoming Show')
  })

  it('excludes episodes belonging to a dropped show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = baseShow({
      tmdbId: 1001,
      name: 'Dropped Show',
      episodes: [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Soon',
          overview: null,
          airDate: isoDaysFromNow(3),
          stillPath: null,
          runtime: 30,
        },
      ],
    })
    const added = await addShow(testUser.supabase, show)
    await setWatchStatus(testUser.supabase, added.id, 'dropped')

    const result = await getUpcomingAired(testUser.supabase, 14)

    expect(result).toHaveLength(0)
  })

  it('returns an empty list when nothing airs in the window', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = baseShow({
      tmdbId: 1002,
      episodes: [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Far Future',
          overview: null,
          airDate: isoDaysFromNow(400),
          stillPath: null,
          runtime: 30,
        },
      ],
    })
    await addShow(testUser.supabase, show)

    const result = await getUpcomingAired(testUser.supabase, 14)

    expect(result).toHaveLength(0)
  })
})
