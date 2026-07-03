import Link from 'next/link'
import { getContinueWatching } from '@/lib/library/continue-watching'
import { getRecentlyAired } from '@/lib/library/recently-aired'
import { createClient } from '@/lib/supabase/server'
import { ContinueWatchingCard } from './continue-watching-card'
import { signOut } from './login/actions'

export default async function Home() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [continueWatching, recentlyAired] = await Promise.all([
    getContinueWatching(supabase),
    getRecentlyAired(supabase),
  ])

  return (
    <main className="min-h-screen bg-neutral-950 p-6 text-neutral-100">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">TV Series Tracker</h1>
            <p className="mt-1 text-sm text-neutral-400">
              Signed in as {user?.email ?? 'unknown'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/search"
              className="rounded-md bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-white"
            >
              Search shows
            </Link>
            <Link
              href="/library"
              className="rounded-md border border-neutral-700 px-4 py-2 text-sm text-neutral-100 hover:bg-neutral-800"
            >
              Library
            </Link>
            <form action={signOut}>
              <button
                type="submit"
                className="rounded-md border border-neutral-700 px-4 py-2 text-sm hover:bg-neutral-800"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>

        <section className="mt-10">
          <h2 className="text-lg font-medium">Continue Watching</h2>
          {continueWatching.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-400">
              Nothing to continue — mark a show as Watching to see it here.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {continueWatching.map(({ show, nextEpisode }) => (
                <ContinueWatchingCard
                  key={show.id}
                  show={show}
                  nextEpisode={nextEpisode}
                />
              ))}
            </div>
          )}
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-medium">Recently Aired</h2>
          {recentlyAired.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-400">
              Nothing aired in the last two weeks.
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2">
              {recentlyAired.map(({ show, episode }) => (
                <li key={episode.id}>
                  <Link
                    href={`/show/${show.tmdb_id}`}
                    className="flex items-center justify-between rounded-md border border-neutral-800 bg-neutral-900 px-4 py-2 hover:bg-neutral-800"
                  >
                    <span className="text-sm text-neutral-100">
                      {show.name} · S{episode.season_number}E
                      {episode.episode_number} · {episode.name ?? 'Untitled'}
                    </span>
                    <span className="text-xs text-neutral-400">
                      {episode.air_date}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}
