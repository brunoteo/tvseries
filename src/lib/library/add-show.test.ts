import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import type { NewShowInput } from './types'

describe('addShow', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  const sampleShow: NewShowInput = {
    tmdbId: 1399,
    name: 'Game of Thrones',
    overview: 'Nine noble families fight for control.',
    posterPath: '/poster.jpg',
    backdropPath: '/backdrop.jpg',
    status: 'Ended',
    firstAirDate: '2011-04-17',
    genres: ['Drama', 'Fantasy'],
    episodes: [
      {
        tmdbEpisodeId: 1,
        seasonNumber: 0,
        episodeNumber: 1,
        name: 'Special',
        overview: null,
        airDate: '2011-01-01',
        stillPath: null,
        runtime: 10,
      },
      {
        tmdbEpisodeId: 2,
        seasonNumber: 1,
        episodeNumber: 1,
        name: 'Winter Is Coming',
        overview: null,
        airDate: '2011-04-17',
        stillPath: null,
        runtime: 62,
      },
      {
        tmdbEpisodeId: 3,
        seasonNumber: 1,
        episodeNumber: 2,
        name: 'The Kingsroad',
        overview: null,
        airDate: '2011-04-24',
        stillPath: null,
        runtime: 56,
      },
    ],
  }

  it('inserts the show and all its episodes', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, sampleShow)

    expect(show.tmdb_id).toBe(1399)
    expect(show.name).toBe('Game of Thrones')
    expect(show.watch_status).toBe('plan_to_watch')

    const { data: episodes, error } = await testUser.supabase
      .from('episodes')
      .select('*')
      .eq('show_id', show.id)
      .order('season_number', { ascending: true })
      .order('episode_number', { ascending: true })

    expect(error).toBeNull()
    expect(episodes).toHaveLength(3)
    expect(episodes?.[0].season_number).toBe(0)
    expect(episodes?.[1].name).toBe('Winter Is Coming')
  })

  it('rejects adding the same tmdb show twice and does not partially insert', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, sampleShow)
    await expect(addShow(testUser.supabase, sampleShow)).rejects.toThrow()

    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('*')
      .eq('show_id', show.id)
    expect(episodes).toHaveLength(3)
  })
})
