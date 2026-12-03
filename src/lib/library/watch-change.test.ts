import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import {
  markEpisodesWatched,
  markSeasonWatched,
  toggleEpisodeWatched,
  undoWatchChange,
} from './watched-episodes'
import type { NewShowInput } from './types'

const seasonWithUnaired: NewShowInput = {
  tmdbId: 970,
  name: 'Airing Show',
  overview: null,
  posterPath: null,
  backdropPath: null,
  status: 'Returning Series',
  firstAirDate: '2020-01-01',
  genres: [],
  episodes: ['2020-01-01', '2020-01-08', '2099-01-01', null].map((airDate, index) => ({
    tmdbEpisodeId: 9700 + index,
    seasonNumber: 1,
    episodeNumber: index + 1,
    name: `E${index + 1}`,
    overview: null,
    airDate,
    stillPath: null,
    runtime: 30,
  })),
}

describe('watch changes', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  async function setup() {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup
    const { supabase } = testUser
    const show = await addShow(supabase, seasonWithUnaired)
    const { data } = await supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
      .order('episode_number')
    const ids = data!.map((row) => row.id)
    const watched = async () => {
      const { data: rows } = await supabase
        .from('watched_episodes')
        .select('episode_id, watched_at')
        .order('watched_at')
      return rows!
    }
    const status = async () => {
      const { data: row } = await supabase
        .from('shows')
        .select('watch_status')
        .eq('id', show.id)
        .single()
      return row!.watch_status
    }
    return { supabase, show, ids, watched, status }
  }

  it('marking a season skips episodes that have not aired or have no date', async () => {
    const { supabase, show, ids, watched } = await setup()
    await markSeasonWatched(supabase, show.id, 1, true, '2026-12-03')
    expect((await watched()).map((row) => row.episode_id).sort()).toEqual(
      [ids[0], ids[1]].sort(),
    )
  })

  it('undoing a mark removes only what it added and restores the status', async () => {
    const { supabase, show, ids, watched, status } = await setup()
    const first = await toggleEpisodeWatched(supabase, ids[0], true)
    expect(await status()).toBe('watching')

    const bulk = await markEpisodesWatched(supabase, show.id, [ids[0], ids[1]])
    expect(bulk.rows.map((row) => row.episodeId)).toEqual([ids[1]])
    await undoWatchChange(supabase, bulk)
    expect((await watched()).map((row) => row.episode_id)).toEqual([ids[0]])

    await undoWatchChange(supabase, first)
    expect(await watched()).toEqual([])
    expect(await status()).toBe('plan_to_watch')
  })

  it('undoing a removal restores the original watch dates', async () => {
    const { supabase, show, ids, watched } = await setup()
    await markEpisodesWatched(supabase, show.id, [ids[0], ids[1]])
    const before = await watched()

    const change = await markSeasonWatched(supabase, show.id, 1, false, '2026-12-03')
    expect(await watched()).toEqual([])

    await undoWatchChange(supabase, change)
    expect(await watched()).toEqual(before)
  })
})
