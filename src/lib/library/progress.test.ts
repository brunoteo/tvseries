import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { toggleEpisodeWatched } from './watched-episodes'
import { getProgress } from './progress'
import type { NewShowInput } from './types'

const showWithSpecialAndSeason: NewShowInput = {
  tmdbId: 400,
  name: 'Progress Show',
  overview: null,
  posterPath: null,
  backdropPath: null,
  status: 'Ended',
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
      seasonNumber: 0,
      episodeNumber: 2,
      name: 'Another Special',
      overview: null,
      airDate: '2020-01-02',
      stillPath: null,
      runtime: 10,
    },
    {
      tmdbEpisodeId: 3,
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'S1E1',
      overview: null,
      airDate: '2020-02-01',
      stillPath: null,
      runtime: 30,
    },
    {
      tmdbEpisodeId: 4,
      seasonNumber: 1,
      episodeNumber: 2,
      name: 'S1E2',
      overview: null,
      airDate: '2020-02-08',
      stillPath: null,
      runtime: 30,
    },
    {
      tmdbEpisodeId: 5,
      seasonNumber: 1,
      episodeNumber: 3,
      name: 'S1E3',
      overview: null,
      airDate: '2020-02-15',
      stillPath: null,
      runtime: 30,
    },
  ],
}

describe('getProgress', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('excludes season 0 specials from total and counts none watched', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, showWithSpecialAndSeason)

    const progress = await getProgress(testUser.supabase, show.id)

    expect(progress.total).toBe(3)
    expect(progress.watched).toBe(0)
  })

  it('counts watched episodes, still excluding specials even if watched', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, showWithSpecialAndSeason)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id, season_number')
      .eq('show_id', show.id)

    const special = episodes!.find((episode) => episode.season_number === 0)!
    const [regularA, regularB] = episodes!.filter(
      (episode) => episode.season_number === 1,
    )

    await toggleEpisodeWatched(testUser.supabase, special.id, true)
    await toggleEpisodeWatched(testUser.supabase, regularA.id, true)
    await toggleEpisodeWatched(testUser.supabase, regularB.id, true)

    const progress = await getProgress(testUser.supabase, show.id)

    expect(progress.total).toBe(3)
    expect(progress.watched).toBe(2)
  })

  it('reports full progress when every non-special episode is watched', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, showWithSpecialAndSeason)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id, season_number')
      .eq('show_id', show.id)

    for (const episode of episodes!.filter((e) => e.season_number === 1)) {
      await toggleEpisodeWatched(testUser.supabase, episode.id, true)
    }

    const progress = await getProgress(testUser.supabase, show.id)

    expect(progress.total).toBe(3)
    expect(progress.watched).toBe(3)
  })
})
