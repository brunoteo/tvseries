import { describe, it, expect } from 'vitest'
import { createTestUserClient } from './test-helpers'

describe('createTestUserClient', () => {
  it('returns a client authenticated as a fresh throwaway user', async () => {
    const { supabase, userId, cleanup } = await createTestUserClient()

    const { data: user, error } = await supabase.auth.getUser()
    expect(error).toBeNull()
    expect(user.user?.id).toBe(userId)

    const { data: shows, error: showsError } = await supabase
      .from('shows')
      .select('*')
    expect(showsError).toBeNull()
    expect(shows).toEqual([])

    await cleanup()
  })

  it('creates isolated users across calls', async () => {
    const userA = await createTestUserClient()
    const userB = await createTestUserClient()

    expect(userA.userId).not.toBe(userB.userId)

    await userA.cleanup()
    await userB.cleanup()
  })
})
