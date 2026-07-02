import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { setWatchStatus } from './watch-status'
import type { NewShowInput } from './types'

const minimalShow: NewShowInput = {
  tmdbId: 100,
  name: 'Test Show',
  overview: null,
  posterPath: null,
  backdropPath: null,
  status: 'Returning Series',
  firstAirDate: '2020-01-01',
  genres: [],
  episodes: [],
}

describe('setWatchStatus', () => {
  let cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    await Promise.all(cleanups.map((cleanup) => cleanup()))
    cleanups = []
  })

  it('updates the watch_status of an owned show', async () => {
    const testUser = await createTestUserClient()
    cleanups.push(testUser.cleanup)

    const show = await addShow(testUser.supabase, minimalShow)
    expect(show.watch_status).toBe('plan_to_watch')

    await setWatchStatus(testUser.supabase, show.id, 'watching')

    const { data: updated } = await testUser.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()

    expect(updated?.watch_status).toBe('watching')
  })

  it('affects no rows for a show owned by another user', async () => {
    const ownerA = await createTestUserClient()
    const ownerB = await createTestUserClient()
    cleanups.push(ownerA.cleanup, ownerB.cleanup)

    const show = await addShow(ownerA.supabase, { ...minimalShow, tmdbId: 101 })

    await setWatchStatus(ownerB.supabase, show.id, 'completed')

    const { data: stillOriginal } = await ownerA.supabase
      .from('shows')
      .select('watch_status')
      .eq('id', show.id)
      .single()

    expect(stillOriginal?.watch_status).toBe('plan_to_watch')
  })
})
