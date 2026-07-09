import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { setFavourite } from './favourite'
import type { NewShowInput } from './types'

const minimalShow: NewShowInput = {
  tmdbId: 800,
  name: 'Favourite Test Show',
  overview: null,
  posterPath: null,
  backdropPath: null,
  status: 'Returning Series',
  firstAirDate: '2020-01-01',
  genres: [],
  episodes: [],
}

describe('setFavourite', () => {
  let cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    await Promise.all(cleanups.map((cleanup) => cleanup()))
    cleanups = []
  })

  it('defaults to false and can be toggled on and off', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, minimalShow)
    expect(show.is_favourite).toBe(false)

    await setFavourite(testUser.supabase, show.id, true)
    const { data: favourited } = await testUser.supabase
      .from('shows')
      .select('is_favourite')
      .eq('id', show.id)
      .single()
    expect(favourited?.is_favourite).toBe(true)

    await setFavourite(testUser.supabase, show.id, false)
    const { data: unfavourited } = await testUser.supabase
      .from('shows')
      .select('is_favourite')
      .eq('id', show.id)
      .single()
    expect(unfavourited?.is_favourite).toBe(false)
  })

  it('affects no rows for a show owned by another user', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanups.push(ownerA.cleanup, ownerB.cleanup)

    const show = await addShow(ownerA.supabase, { ...minimalShow, tmdbId: 801 })

    await setFavourite(ownerB.supabase, show.id, true)

    const { data: stillOriginal } = await ownerA.supabase
      .from('shows')
      .select('is_favourite')
      .eq('id', show.id)
      .single()

    expect(stillOriginal?.is_favourite).toBe(false)
  })
})
