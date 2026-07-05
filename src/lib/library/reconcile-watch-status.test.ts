import { describe, it, expect, afterEach } from 'vitest'
import {
  reconcileAfterWatchChange,
  reconcileAfterRefresh,
} from './reconcile-watch-status'

describe('reconcileAfterWatchChange', () => {
  it('never changes a dropped show', () => {
    expect(
      reconcileAfterWatchChange('dropped', 'Ended', { watched: 3, total: 3 }),
    ).toBeNull()
    expect(
      reconcileAfterWatchChange('dropped', 'Returning Series', {
        watched: 0,
        total: 3,
      }),
    ).toBeNull()
  })

  it('moves plan_to_watch to watching once an episode is watched', () => {
    expect(
      reconcileAfterWatchChange('plan_to_watch', 'Returning Series', {
        watched: 1,
        total: 10,
      }),
    ).toBe('watching')
  })

  it('leaves plan_to_watch alone when nothing is watched yet', () => {
    expect(
      reconcileAfterWatchChange('plan_to_watch', 'Returning Series', {
        watched: 0,
        total: 10,
      }),
    ).toBeNull()
  })

  it('leaves watching alone while not all episodes are watched', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Returning Series', {
        watched: 4,
        total: 10,
      }),
    ).toBeNull()
  })

  it('moves to completed when all watched and status is Ended', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Ended', { watched: 10, total: 10 }),
    ).toBe('completed')
  })

  it('moves to completed when all watched and status is Canceled', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Canceled', {
        watched: 10,
        total: 10,
      }),
    ).toBe('completed')
  })

  it('does not move to completed when all watched but status is Returning Series', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Returning Series', {
        watched: 10,
        total: 10,
      }),
    ).toBeNull()
  })

  it('never treats a 0-total show as all-watched', () => {
    expect(
      reconcileAfterWatchChange('watching', 'Ended', { watched: 0, total: 0 }),
    ).toBeNull()
  })

  it('reverts completed to watching when progress drops below 100%', () => {
    expect(
      reconcileAfterWatchChange('completed', 'Ended', { watched: 9, total: 10 }),
    ).toBe('watching')
  })

  it('leaves completed alone when it is still all-watched', () => {
    expect(
      reconcileAfterWatchChange('completed', 'Ended', {
        watched: 10,
        total: 10,
      }),
    ).toBeNull()
  })

  it('leaves completed alone when still all-watched but show is no longer terminal', () => {
    expect(
      reconcileAfterWatchChange('completed', 'Returning Series', {
        watched: 10,
        total: 10,
      }),
    ).toBeNull()
  })
})

describe('reconcileAfterRefresh', () => {
  it('never changes a dropped show', () => {
    expect(
      reconcileAfterRefresh('dropped', 'Returning Series', {
        watched: 5,
        total: 10,
      }),
    ).toBeNull()
  })

  it('moves completed to plan_to_watch when new unwatched episodes appear', () => {
    expect(
      reconcileAfterRefresh('completed', 'Returning Series', {
        watched: 10,
        total: 12,
      }),
    ).toBe('plan_to_watch')
  })

  it('moves to completed when all watched and status is now terminal', () => {
    expect(
      reconcileAfterRefresh('watching', 'Ended', { watched: 10, total: 10 }),
    ).toBe('completed')
  })

  it('leaves watching and plan_to_watch alone otherwise', () => {
    expect(
      reconcileAfterRefresh('watching', 'Returning Series', {
        watched: 4,
        total: 10,
      }),
    ).toBeNull()
    expect(
      reconcileAfterRefresh('plan_to_watch', 'Returning Series', {
        watched: 0,
        total: 10,
      }),
    ).toBeNull()
  })

  it('leaves completed alone when still all-watched', () => {
    expect(
      reconcileAfterRefresh('completed', 'Ended', { watched: 10, total: 10 }),
    ).toBeNull()
  })

  it('leaves completed alone when still all-watched but show is no longer terminal', () => {
    expect(
      reconcileAfterRefresh('completed', 'Returning Series', {
        watched: 10,
        total: 10,
      }),
    ).toBeNull()
  })
})

import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { toggleEpisodeWatched } from './watched-episodes'
import {
  reconcileWatchStatusAfterWatchChange,
  reconcileWatchStatusAfterRefresh,
} from './reconcile-watch-status'
import type { NewShowInput } from './types'

const oneEpisodeEndedShow: NewShowInput = {
  tmdbId: 900,
  name: 'Wrapper Show',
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
  ],
}

describe('reconcileWatchStatusAfterWatchChange (wrapper)', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('flips watch_status to completed once the only episode is watched on an Ended show', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, oneEpisodeEndedShow)
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)

    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)
    await reconcileWatchStatusAfterWatchChange(testUser.supabase, show.id)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('completed')
  })

  it('does nothing when no rule applies', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...oneEpisodeEndedShow,
      tmdbId: 901,
    })

    await reconcileWatchStatusAfterWatchChange(testUser.supabase, show.id)

    const { data: unchanged } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(unchanged?.watch_status).toBe('plan_to_watch')
  })
})

describe('reconcileWatchStatusAfterRefresh (wrapper)', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('drops a completed show back to plan_to_watch when it is no longer all-watched', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(testUser.supabase, {
      ...oneEpisodeEndedShow,
      tmdbId: 902,
    })
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
    await toggleEpisodeWatched(testUser.supabase, episodes![0].id, true)
    await reconcileWatchStatusAfterWatchChange(testUser.supabase, show.id)

    await testUser.supabase
      .from('episodes')
      .insert({
        show_id: show.id,
        tmdb_episode_id: 2,
        season_number: 1,
        episode_number: 2,
        name: 'S1E2',
        overview: null,
        air_date: '2020-01-08',
        still_path: null,
        runtime: 30,
      })

    await reconcileWatchStatusAfterRefresh(testUser.supabase, show.id)

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()
    expect(updated?.watch_status).toBe('plan_to_watch')
  })
})
