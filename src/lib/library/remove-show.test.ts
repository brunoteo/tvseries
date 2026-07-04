import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { removeShow } from './remove-show'
import type { NewShowInput } from './types'

const minimalShow: NewShowInput = {
  tmdbId: 200,
  name: 'Test Show',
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
      name: 'Pilot',
      overview: null,
      airDate: '2020-01-01',
      stillPath: null,
      runtime: 45,
    },
  ],
}

describe('removeShow', () => {
  let cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    await Promise.all(cleanups.map((cleanup) => cleanup()))
    cleanups = []
  })

  it('deletes the show and cascades to its episodes', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, minimalShow)

    await removeShow(testUser.supabase, show.id)

    const { data: remainingShow } = await testUser.supabase
      .from('shows')
      .select('*')
      .eq('id', show.id)
      .maybeSingle()
    expect(remainingShow).toBeNull()

    const { data: remainingEpisodes } = await testUser.supabase
      .from('episodes')
      .select('*')
      .eq('show_id', show.id)
    expect(remainingEpisodes).toHaveLength(0)
  })

  it('affects no rows for a show owned by another user', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanups.push(ownerA.cleanup, ownerB.cleanup)

    const show = await addShow(ownerA.supabase, { ...minimalShow, tmdbId: 201 })

    await removeShow(ownerB.supabase, show.id)

    const { data: stillThere } = await ownerA.supabase
      .from('shows')
      .select('*')
      .eq('id', show.id)
      .maybeSingle()
    expect(stillThere).not.toBeNull()
  })
})
