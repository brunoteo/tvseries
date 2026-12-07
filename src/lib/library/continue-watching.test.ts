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
    expect(result[0].followingEpisode?.episode_number).toBe(2)
    expect(result[0].remaining).toBe(2)
  })

  it('has no following episode when the next one is the last aired', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, pastShow)
    await setWatchStatus(testUser.supabase, show.id, 'watching')
    const { data: first } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
      .eq('episode_number', 1)
      .single()
    await toggleEpisodeWatched(testUser.supabase, first!.id, true)

    const [item] = await getContinueWatching(testUser.supabase)

    expect(item.nextEpisode.episode_number).toBe(2)
    expect(item.followingEpisode).toBeNull()
    expect(item.remaining).toBe(1)
  })

  it('returns show and episode rows exactly as the tables do', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, { ...pastShow, voteAverage: 8.25, voteCount: 12 })
    await setWatchStatus(testUser.supabase, show.id, 'watching')
    const { data: showRow } = await testUser.supabase
      .from('shows')
      .select('*')
      .eq('id', show.id)
      .single()
    const { data: episodeRows } = await testUser.supabase
      .from('episodes')
      .select('*')
      .eq('show_id', show.id)
      .order('episode_number')

    const [item] = await getContinueWatching(testUser.supabase)

    expect(item.show).toEqual(showRow)
    expect(item.nextEpisode).toEqual(episodeRows![0])
    expect(item.followingEpisode).toEqual(episodeRows![1])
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

  it('orders items by most recently watched episode, most recent first', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const showA = await addShow(testUser.supabase, { ...pastShow, tmdbId: 810 })
    await setWatchStatus(testUser.supabase, showA.id, 'watching')
    const showB = await addShow(testUser.supabase, { ...pastShow, tmdbId: 811 })
    await setWatchStatus(testUser.supabase, showB.id, 'watching')

    const { data: episodesA } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', showA.id)
      .eq('episode_number', 1)
    const { data: episodesB } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', showB.id)
      .eq('episode_number', 1)

    await testUser.supabase
      .from('watched_episodes')
      .insert({ episode_id: episodesA![0].id, watched_at: '2020-01-01T00:00:00Z' })
    await testUser.supabase
      .from('watched_episodes')
      .insert({ episode_id: episodesB![0].id, watched_at: '2020-06-01T00:00:00Z' })

    const result = await getContinueWatching(testUser.supabase)

    expect(result.map((item) => item.show.id)).toEqual([showB.id, showA.id])
  })

  it('falls back to added_at order for shows with no watched episodes', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const showA = await addShow(testUser.supabase, { ...pastShow, tmdbId: 812 })
    await setWatchStatus(testUser.supabase, showA.id, 'watching')
    const showB = await addShow(testUser.supabase, { ...pastShow, tmdbId: 813 })
    await setWatchStatus(testUser.supabase, showB.id, 'watching')

    const result = await getContinueWatching(testUser.supabase)

    expect(result.map((item) => item.show.id)).toEqual([showA.id, showB.id])
  })

  it('ranks a watched show above an unwatched show regardless of added_at', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const unwatched = await addShow(testUser.supabase, { ...pastShow, tmdbId: 814 })
    await setWatchStatus(testUser.supabase, unwatched.id, 'watching')
    const watched = await addShow(testUser.supabase, { ...pastShow, tmdbId: 815 })
    await setWatchStatus(testUser.supabase, watched.id, 'watching')

    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', watched.id)
      .eq('episode_number', 1)
    await testUser.supabase
      .from('watched_episodes')
      .insert({ episode_id: episodes![0].id, watched_at: '2020-01-01T00:00:00Z' })

    const result = await getContinueWatching(testUser.supabase)

    expect(result.map((item) => item.show.id)).toEqual([watched.id, unwatched.id])
  })
})
