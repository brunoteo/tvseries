import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import {
  toggleEpisodeWatched,
  markSeasonWatched,
  markEpisodesWatched,
  getWatchedEpisodeIds,
} from './watched-episodes'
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

const showWithTwoSeasons: NewShowInput = {
  tmdbId: 300,
  name: 'Season Mark Show',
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

describe('markSeasonWatched', () => {
  let cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    await Promise.all(cleanups.map((cleanup) => cleanup()))
    cleanups = []
  })

  it('marks every episode in a season watched, leaving other seasons untouched', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, showWithTwoSeasons)

    await markSeasonWatched(testUser.supabase, show.id, 1, true)

    const { data: watched } = await testUser.supabase
      .from('watched_episodes')
      .select('episode_id, episodes!inner(season_number)')
    expect(watched).toHaveLength(2)
    expect(
      watched?.every((row) => row.episodes.season_number === 1),
    ).toBe(true)
  })

  it('unmarks every episode in a season', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, showWithTwoSeasons)

    await markSeasonWatched(testUser.supabase, show.id, 1, true)
    await markSeasonWatched(testUser.supabase, show.id, 1, false)

    const { data: watched } = await testUser.supabase
      .from('watched_episodes')
      .select('episode_id')
    expect(watched).toHaveLength(0)
  })
})

describe('getWatchedEpisodeIds', () => {
  let cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    await Promise.all(cleanups.map((cleanup) => cleanup()))
    cleanups = []
  })

  it('returns only the watched episode ids for the given show', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const showA = await addShow(testUser.supabase, {
      ...showWithTwoSeasons,
      tmdbId: 302,
    })
    const showB = await addShow(testUser.supabase, {
      ...showWithTwoSeasons,
      tmdbId: 303,
    })

    const { data: episodesA } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', showA.id)
    const { data: episodesB } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', showB.id)

    await toggleEpisodeWatched(testUser.supabase, episodesA![0].id, true)
    await toggleEpisodeWatched(testUser.supabase, episodesB![0].id, true)

    const watchedIds = await getWatchedEpisodeIds(testUser.supabase, showA.id)

    expect(watchedIds.has(episodesA![0].id)).toBe(true)
    expect(watchedIds.has(episodesB![0].id)).toBe(false)
    expect(watchedIds.size).toBe(1)
  })

  it('returns an empty set when nothing is watched', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, {
      ...showWithTwoSeasons,
      tmdbId: 304,
    })

    const watchedIds = await getWatchedEpisodeIds(testUser.supabase, show.id)

    expect(watchedIds.size).toBe(0)
  })
})

const twoEpisodeEndedShow: NewShowInput = {
  tmdbId: 950,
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

describe('toggleEpisodeWatched (watch_status side effect)', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('moves plan_to_watch to watching on the first watched episode', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, twoEpisodeEndedShow)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
      .order('episode_number', { ascending: true })

    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('watching')
  })

  it('moves to completed once every episode is watched on an Ended show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...twoEpisodeEndedShow,
      tmdbId: 951,
    })
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
      .order('episode_number', { ascending: true })

    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)
    await toggleEpisodeWatched(testUser.supabase, episodes![1].id, true)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('completed')
  })

  it('reverts completed to watching when an episode is un-watched', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...twoEpisodeEndedShow,
      tmdbId: 952,
    })
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
      .order('episode_number', { ascending: true })

    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)
    await toggleEpisodeWatched(testUser.supabase, episodes![1].id, true)
    await toggleEpisodeWatched(testUser.supabase, episodes![1].id, false)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('watching')
  })

  it('never auto-touches a dropped show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...twoEpisodeEndedShow,
      tmdbId: 953,
    })
    await testUser.supabase
      .from('shows')
      .update({ watch_status: 'dropped' })
      .eq('id', show.id)

    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('dropped')
  })
})

describe('markSeasonWatched (watch_status side effect)', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('moves to completed when marking the whole (only) season watched on an Ended show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...twoEpisodeEndedShow,
      tmdbId: 954,
    })

    await markSeasonWatched(testUser.supabase, show.id, 1, true)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('completed')
  })
})

describe('markEpisodesWatched', () => {
  let cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    await Promise.all(cleanups.map((cleanup) => cleanup()))
    cleanups = []
  })

  it('marks the given episode ids watched, leaving others untouched', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, {
      ...showWithTwoSeasons,
      tmdbId: 960,
    })
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id, season_number, episode_number')
      .eq('show_id', show.id)
      .order('season_number', { ascending: true })
      .order('episode_number', { ascending: true })

    const [s1e1, s1e2] = episodes!

    await markEpisodesWatched(testUser.supabase, show.id, [s1e1.id, s1e2.id])

    const watchedIds = await getWatchedEpisodeIds(testUser.supabase, show.id)
    expect(watchedIds.has(s1e1.id)).toBe(true)
    expect(watchedIds.has(s1e2.id)).toBe(true)
    expect(watchedIds.size).toBe(2)
  })

  it('is idempotent for episodes already watched', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, {
      ...showWithTwoSeasons,
      tmdbId: 961,
    })
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
    const episodeId = episodes![0].id

    await markEpisodesWatched(testUser.supabase, show.id, [episodeId])
    await markEpisodesWatched(testUser.supabase, show.id, [episodeId])

    const { data } = await testUser.supabase
      .from('watched_episodes')
      .select('episode_id')
      .eq('episode_id', episodeId)
    expect(data).toHaveLength(1)
  })

  it('reconciles watch_status after a bulk mark, moving an Ended show to completed', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, {
      ...twoEpisodeEndedShow,
      tmdbId: 962,
    })
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)

    await markEpisodesWatched(
      testUser.supabase,
      show.id,
      episodes!.map((episode) => episode.id),
    )

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('completed')
  })
})
