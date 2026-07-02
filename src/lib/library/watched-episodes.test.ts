import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { toggleEpisodeWatched } from './watched-episodes'
import type { NewShowInput } from './types'

const showWithOneEpisode: NewShowInput = {
  tmdbId: 200,
  name: 'Toggle Show',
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
      name: 'Pilot',
      overview: null,
      airDate: '2020-01-01',
      stillPath: null,
      runtime: 30,
    },
  ],
}

describe('toggleEpisodeWatched', () => {
  let cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    await Promise.all(cleanups.map((cleanup) => cleanup()))
    cleanups = []
  })

  it('marks an episode watched and then unwatched', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, showWithOneEpisode)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
    const episodeId = episodes![0].id

    await toggleEpisodeWatched(testUser.supabase, episodeId, true)
    const { data: afterWatch } = await testUser.supabase
      .from('watched_episodes')
      .select('episode_id')
      .eq('episode_id', episodeId)
    expect(afterWatch).toHaveLength(1)

    await toggleEpisodeWatched(testUser.supabase, episodeId, false)
    const { data: afterUnwatch } = await testUser.supabase
      .from('watched_episodes')
      .select('episode_id')
      .eq('episode_id', episodeId)
    expect(afterUnwatch).toHaveLength(0)
  })

  it('is idempotent when marking an already-watched episode watched', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, showWithOneEpisode)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
    const episodeId = episodes![0].id

    await toggleEpisodeWatched(testUser.supabase, episodeId, true)
    await toggleEpisodeWatched(testUser.supabase, episodeId, true)

    const { data } = await testUser.supabase
      .from('watched_episodes')
      .select('episode_id')
      .eq('episode_id', episodeId)
    expect(data).toHaveLength(1)
  })

  it('cannot toggle an episode belonging to another user', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanups.push(ownerA.cleanup, ownerB.cleanup)

    const show = await addShow(ownerA.supabase, {
      ...showWithOneEpisode,
      tmdbId: 201,
    })
    const { data: episodes } = await ownerA.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
    const episodeId = episodes![0].id

    await expect(
      toggleEpisodeWatched(ownerB.supabase, episodeId, true),
    ).rejects.toThrow()

    const { data: watchedByA } = await ownerA.supabase
      .from('watched_episodes')
      .select('episode_id')
      .eq('episode_id', episodeId)
    expect(watchedByA).toHaveLength(0)
  })
})
