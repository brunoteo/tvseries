import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { getShowByTmdbId } from './get-show'
import type { NewShowInput } from './types'

const sampleShow: NewShowInput = {
  tmdbId: 500,
  name: 'Detail Show',
  overview: 'A show with two seasons.',
  posterPath: '/poster.jpg',
  backdropPath: '/backdrop.jpg',
  status: 'Ended',
  firstAirDate: '2020-01-01',
  genres: ['Drama'],
  episodes: [
    {
      tmdbEpisodeId: 1,
      seasonNumber: 1,
      episodeNumber: 2,
      name: 'S1E2',
      overview: null,
      airDate: '2020-01-08',
      stillPath: null,
      runtime: 30,
    },
    {
      tmdbEpisodeId: 2,
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'S1E1',
      overview: null,
      airDate: '2020-01-01',
      stillPath: null,
      runtime: 30,
    },
    {
      tmdbEpisodeId: 3,
      seasonNumber: 2,
      episodeNumber: 1,
      name: 'S2E1',
      overview: null,
      airDate: '2021-01-01',
      stillPath: null,
      runtime: 30,
    },
  ],
}

describe('getShowByTmdbId', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns the show and its episodes ordered by season then episode number', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    await addShow(testUser.supabase, sampleShow)

    const result = await getShowByTmdbId(testUser.supabase, 500)

    expect(result).not.toBeNull()
    expect(result?.show.name).toBe('Detail Show')
    expect(
      result?.episodes.map((e) => [e.season_number, e.episode_number]),
    ).toEqual([
      [1, 1],
      [1, 2],
      [2, 1],
    ])
  })

  it('returns null when no show with that tmdb_id exists for this user', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const result = await getShowByTmdbId(testUser.supabase, 999999)

    expect(result).toBeNull()
  })

  it('returns null for a show that belongs to another user', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanup = async () => {
      await ownerA.cleanup()
      await ownerB.cleanup()
    }

    await addShow(ownerA.supabase, { ...sampleShow, tmdbId: 501 })

    const result = await getShowByTmdbId(ownerB.supabase, 501)

    expect(result).toBeNull()
  })
})
