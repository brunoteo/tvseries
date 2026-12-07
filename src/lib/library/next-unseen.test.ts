import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { toggleEpisodeWatched } from './watched-episodes'
import { getNextUnseenEpisode, getNextUnseenEpisodes } from './next-unseen'
import type { NewShowInput } from './types'

const TODAY = '2026-01-01'

const showForNextUnseen: NewShowInput = {
  tmdbId: 500,
  name: 'Next Unseen Show',
  overview: null,
  posterPath: null,
  backdropPath: null,
  status: 'Returning Series',
  firstAirDate: '2020-01-01',
  genres: [],
  episodes: [
    {
      tmdbEpisodeId: 1,
      seasonNumber: 0,
      episodeNumber: 1,
      name: 'Special',
      overview: null,
      airDate: '2020-01-01',
      stillPath: null,
      runtime: 10,
    },
    {
      tmdbEpisodeId: 2,
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'S1E1',
      overview: null,
      airDate: '2020-02-01',
      stillPath: null,
      runtime: 30,
    },
    {
      tmdbEpisodeId: 3,
      seasonNumber: 1,
      episodeNumber: 2,
      name: 'S1E2',
      overview: null,
      airDate: '2020-02-08',
      stillPath: null,
      runtime: 30,
    },
    {
      tmdbEpisodeId: 4,
      seasonNumber: 1,
      episodeNumber: 3,
      name: 'S1E3 (unaired)',
      overview: null,
      airDate: '2099-01-01',
      stillPath: null,
      runtime: 30,
    },
  ],
}

describe('getNextUnseenEpisode', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns the earliest aired unwatched episode, skipping season 0', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, showForNextUnseen)

    const next = await getNextUnseenEpisode(testUser.supabase, show.id, TODAY)

    expect(next?.name).toBe('S1E1')
  });

  it('advances to the next episode once the current one is watched', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, showForNextUnseen)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id, name')
      .eq('show_id', show.id)

    const first = episodes!.find((e) => e.name === 'S1E1')!
    await toggleEpisodeWatched(testUser.supabase, first.id, true)

    const next = await getNextUnseenEpisode(testUser.supabase, show.id, TODAY)
    expect(next?.name).toBe('S1E2')
  })

  it('excludes unaired episodes even if unwatched', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, showForNextUnseen)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id, name')
      .eq('show_id', show.id)

    for (const name of ['S1E1', 'S1E2']) {
      const episode = episodes!.find((e) => e.name === name)!
      await toggleEpisodeWatched(testUser.supabase, episode.id, true)
    }

    const next = await getNextUnseenEpisode(testUser.supabase, show.id, TODAY)
    expect(next).toBeNull()
  })

  it("counts an episode as aired from the user's own today, not the database's", async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, showForNextUnseen)

    // S1E1 airs on 2020-02-01.
    expect(await getNextUnseenEpisode(testUser.supabase, show.id, '2020-01-31')).toBeNull()
    expect((await getNextUnseenEpisode(testUser.supabase, show.id, '2020-02-01'))?.name).toBe(
      'S1E1',
    )
  })

  it('returns the next episodes in watch order, up to the limit, aired only', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, showForNextUnseen)

    const two = await getNextUnseenEpisodes(testUser.supabase, show.id, TODAY, 2)
    expect(two.map((e) => e.name)).toEqual(['S1E1', 'S1E2'])

    const all = await getNextUnseenEpisodes(testUser.supabase, show.id, TODAY, 10)
    expect(all.map((e) => e.name)).toEqual(['S1E1', 'S1E2'])
  })
})
