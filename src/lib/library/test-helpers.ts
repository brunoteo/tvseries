import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(
      `Missing required test env var: ${name}. Is the local Supabase stack ` +
        `running ("pnpm db:start") and .env.test.local populated?`,
    )
  }
  return value
}

/**
 * Creates a throwaway auth user via the admin API and returns a Supabase
 * client authenticated as that user, plus a teardown function that deletes
 * the user (and, via ON DELETE CASCADE, all their library data).
 */
export async function createTestUserClient(): Promise<{
  supabase: SupabaseClient<Database>
  userId: string
  cleanup: () => Promise<void>
}> {
  const url = requireEnv('SUPABASE_TEST_URL')
  const anonKey = requireEnv('SUPABASE_TEST_ANON_KEY')
  const serviceRoleKey = requireEnv('SUPABASE_TEST_SERVICE_ROLE_KEY')

  const email = `test-${randomUUID()}@example.com`
  const password = randomUUID()

  const adminClient = createClient<Database>(url, serviceRoleKey)
  const { data: created, error: createError } =
    await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })
  if (createError || !created.user) {
    throw new Error(`Failed to create test user: ${createError?.message}`)
  }

  const supabase = createClient<Database>(url, anonKey)
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  })
  if (signInError) {
    throw new Error(`Failed to sign in test user: ${signInError.message}`)
  }

  return {
    supabase,
    userId: created.user.id,
    cleanup: async () => {
      const { error } = await adminClient.auth.admin.deleteUser(created.user.id)
      if (error) {
        throw new Error(`Failed to clean up test user: ${error.message}`)
      }
    },
  }
}
