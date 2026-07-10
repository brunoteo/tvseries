import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { toggleEpisodeWatched } from './watched-episodes'
import { refreshShow } from './refresh-show'
import type { NewShowInput } from './types'

const originalShow: NewShowInput = {
  tmdbId: 600,
  name: 'Refresh Show',
  overview: 'Original overview.',
  posterPath: '/poster.jpg',
  backdropPath: '/backdrop.jpg',
  status: 'Returning Series',
  firstAirDate: '2020-01-01',
  genres: ['Drama'],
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

describe('refreshShow', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('updates show metadata, bumps last_refreshed_at, and adds new episodes', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const added = await addShow(testUser.supabase, originalShow)

    const refreshed = await refreshShow(testUser.supabase, added.id, {
      ...originalShow,
      overview: 'Updated overview.',
      status: 'Ended',
      episodes: [
        ...originalShow.episodes,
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
    })

    expect(refreshed.overview).toBe('Updated overview.')
    expect(refreshed.status).toBe('Ended')
    expect(new Date(refreshed.last_refreshed_at).getTime()).toBeGreaterThanOrEqual(
      new Date(added.last_refreshed_at).getTime(),
    )

    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('*')
      .eq('show_id', added.id)
      .order('episode_number', { ascending: true })
    expect(episodes).toHaveLength(2)
  })

  it('preserves episode identity (and watched state) for unchanged episodes across a refresh', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const added = await addShow(testUser.supabase, originalShow)
    const { data: episodesBefore } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', added.id)
    const episodeId = episodesBefore![0].id

    await toggleEpisodeWatched(testUser.supabase, episodeId, true)

    await refreshShow(testUser.supabase, added.id, originalShow)

    const { data: episodesAfter } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', added.id)
    expect(episodesAfter![0].id).toBe(episodeId)

    const { data: watched } = await testUser.supabase
      .from('watched_episodes')
      .select('episode_id')
      .eq('episode_id', episodeId)
    expect(watched).toHaveLength(1)
  })

  it('rejects refreshing a show that belongs to another user', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanup = async () => {
      await ownerA.cleanup()
      await ownerB.cleanup()
    }

    const added = await addShow(ownerA.supabase, {
      ...originalShow,
      tmdbId: 601,
    })

    await expect(
      refreshShow(ownerB.supabase, added.id, originalShow),
    ).rejects.toThrow()
  })

  it('drops a completed show back to plan_to_watch when refresh reveals new unwatched episodes', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const added = await addShow(testUser.supabase, {
      ...originalShow,
      tmdbId: 602,
      status: 'Ended',
    })
    const { data: episodesBefore } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', added.id)
    await toggleEpisodeWatched(testUser.supabase, episodesBefore![0].id, true)

    const { data: completedShow } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', added.id)
      .single()
    expect(completedShow?.watch_status).toBe('completed')

    const refreshed = await refreshShow(testUser.supabase, added.id, {
      ...originalShow,
      tmdbId: 602,
      status: 'Returning Series',
      episodes: [
        ...originalShow.episodes,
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
    })

    expect(refreshed.watch_status).toBe('plan_to_watch')
  })

  it('updates vote_average and vote_count on refresh', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const added = await addShow(testUser.supabase, originalShow)

    const refreshed = await refreshShow(testUser.supabase, added.id, {
      ...originalShow,
      voteAverage: 9.1,
      voteCount: 5000,
      episodes: originalShow.episodes.map((episode) => ({
        ...episode,
        voteAverage: 8.8,
        voteCount: 120,
      })),
    })

    expect(refreshed.vote_average).toBe(9.1)
    expect(refreshed.vote_count).toBe(5000)

    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('*')
      .eq('show_id', added.id)

    expect(episodes?.[0].vote_average).toBe(8.8)
    expect(episodes?.[0].vote_count).toBe(120)
  })
})
