import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { setWatchStatus } from './watch-status'
import { toggleEpisodeWatched } from './watched-episodes'
import { listShows } from './list-shows'
import { setFavourite } from './favourite'
import type { NewShowInput } from './types'

const sampleShow: NewShowInput = {
  tmdbId: 700,
  name: 'List Show A',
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
    {
      tmdbEpisodeId: 2,
      seasonNumber: 1,
      episodeNumber: 2,
      name: 'S1E2',
      overview: null,
      airDate: '2020-01-08',
      stillPath: null,
      runtime: 30,
    },
  ],
}

describe('listShows', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns every show for the current user with computed progress', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const added = await addShow(testUser.supabase, sampleShow)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', added.id)
      .order('episode_number', { ascending: true })
    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)

    const result = await listShows(testUser.supabase)

    expect(result).toHaveLength(1)
    expect(result[0].show.name).toBe('List Show A')
    expect(result[0].progress).toEqual({ watched: 1, total: 2 })
  })

  it('filters by watch_status when provided', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const watching = await addShow(testUser.supabase, {
      ...sampleShow,
      tmdbId: 701,
    })
    const planned = await addShow(testUser.supabase, {
      ...sampleShow,
      tmdbId: 702,
    })
    await setWatchStatus(testUser.supabase, watching.id, 'watching')

    const result = await listShows(testUser.supabase, 'watching')

    expect(result).toHaveLength(1)
    expect(result[0].show.id).toBe(watching.id)
    expect(result.some((item) => item.show.id === planned.id)).toBe(false)
  })

  it('filters by favourite when provided', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const favourite = await addShow(testUser.supabase, {
      ...sampleShow,
      tmdbId: 704,
    })
    const notFavourite = await addShow(testUser.supabase, {
      ...sampleShow,
      tmdbId: 705,
    })
    await setFavourite(testUser.supabase, favourite.id, true)

    const result = await listShows(testUser.supabase, 'favourite')

    expect(result).toHaveLength(1)
    expect(result[0].show.id).toBe(favourite.id)
    expect(result.some((item) => item.show.id === notFavourite.id)).toBe(false)
  })

  it('does not return another user\'s shows', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanup = async () => {
      await ownerA.cleanup()
      await ownerB.cleanup()
    }

    await addShow(ownerA.supabase, { ...sampleShow, tmdbId: 703 })

    const result = await listShows(ownerB.supabase)

    expect(result).toHaveLength(0)
  })
})
