import { createClient } from '@/lib/supabase/server'
import { signOut } from './login/actions'

export default async function Home() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-neutral-950 p-6 text-neutral-100">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">TV Series Tracker</h1>
        <p className="mt-2 text-neutral-400">
          Signed in as {user?.email ?? 'unknown'}
        </p>
      </div>

      <form action={signOut}>
        <button
          type="submit"
          className="rounded-md border border-neutral-700 px-4 py-2 text-sm hover:bg-neutral-800"
        >
          Sign out
        </button>
      </form>
    </main>
  )
}
