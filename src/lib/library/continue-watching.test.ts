import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { setWatchStatus } from './watch-status'
import { toggleEpisodeWatched } from './watched-episodes'
import { getContinueWatching } from './continue-watching'
import type { NewShowInput } from './types'

const pastShow: NewShowInput = {
  tmdbId: 800,
  name: 'Continue Show',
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

const futureOnlyShow: NewShowInput = {
  tmdbId: 801,
  name: 'Not Aired Yet',
  overview: null,
  posterPath: null,
  backdropPath: null,
  status: 'Returning Series',
  firstAirDate: '2099-01-01',
  genres: [],
  episodes: [
    {
      tmdbEpisodeId: 3,
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'S1E1',
      overview: null,
      airDate: '2099-01-01',
      stillPath: null,
      runtime: 30,
    },
  ],
}

describe('getContinueWatching', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns the earliest unwatched aired episode for each watching show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, pastShow)
    await setWatchStatus(testUser.supabase, show.id, 'watching')

    const result = await getContinueWatching(testUser.supabase)

    expect(result).toHaveLength(1)
    expect(result[0].show.id).toBe(show.id)
    expect(result[0].nextEpisode.episode_number).toBe(1)
  })

  it('excludes shows that are not marked watching', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    await addShow(testUser.supabase, pastShow)

    const result = await getContinueWatching(testUser.supabase)

    expect(result).toHaveLength(0)
  })

  it('excludes watching shows with no unseen aired episode', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const caughtUp = await addShow(testUser.supabase, {
      ...pastShow,
      tmdbId: 802,
    })
    await setWatchStatus(testUser.supabase, caughtUp.id, 'watching')
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', caughtUp.id)
    for (const episode of episodes ?? []) {
      await toggleEpisodeWatched(testUser.supabase, episode.id, true)
    }

    const notAiredYet = await addShow(testUser.supabase, futureOnlyShow)
    await setWatchStatus(testUser.supabase, notAiredYet.id, 'watching')

    const result = await getContinueWatching(testUser.supabase)

    expect(result).toHaveLength(0)
  })
})
