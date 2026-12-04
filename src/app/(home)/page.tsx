import Link from 'next/link'
import { AccountMenu } from './account-menu'
import { WatchQueue } from './watch-queue'
import { Poster } from '../ui/poster'
import { ShowLink } from '../ui/show-link'
import { addDays, formatRelativeDate } from '@/lib/date/date'
import { getToday } from '@/lib/date/server'
import { getCalendar } from '@/lib/library/calendar'
import { getContinueWatching } from '@/lib/library/continue-watching'
import { createClient } from '@/lib/supabase/server'

const COMING_UP_DAYS = 14
const COMING_UP_MAX = 5

export default async function Home() {
  const today = await getToday()
  const supabase = await createClient()

  const [
    {
      data: { user },
    },
    queue,
    upcoming,
  ] = await Promise.all([
    supabase.auth.getUser(),
    getContinueWatching(supabase, today),
    getCalendar(supabase, { from: addDays(today, 1), to: addDays(today, COMING_UP_DAYS) }),
  ])

  return (
    <main className="page flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-4xl">Up next</h1>
        <AccountMenu userEmail={user?.email ?? null} />
      </div>

      {queue.length > 0 ? (
        <WatchQueue items={queue} />
      ) : (
        <div className="flex flex-col gap-4 rounded-3xl bg-surface-strong p-5">
          <p className="text-base text-secondary">
            Nothing to watch right now. Set a show to Watching and its next episode appears here.
          </p>
          <div className="flex gap-3">
            <Link
              href="/search"
              className="pressable flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-gold font-semibold text-ink"
            >
              Find a show
            </Link>
            <Link
              href="/library?status=plan_to_watch"
              className="pressable flex min-h-12 flex-1 items-center justify-center rounded-2xl border border-border"
            >
              Your plan
            </Link>
          </div>
        </div>
      )}

      {upcoming.length > 0 ? (
        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Coming up</h2>
            <Link
              href="/calendar"
              className="-mr-2 flex min-h-11 items-center px-2 text-sm text-gold"
            >
              Open calendar
            </Link>
          </div>
          <ul>
            {upcoming.slice(0, COMING_UP_MAX).map(({ show, episode }) => (
              <li key={episode.id}>
                <ShowLink
                  show={{ tmdbId: show.tmdb_id, name: show.name, posterPath: show.poster_path }}
                  className="flex min-h-16 items-center gap-3.5 py-1.5"
                >
                  <Poster path={show.poster_path} sizes="40px" className="w-10 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base">{show.name}</span>
                    <span className="block truncate text-sm text-muted">
                      S{episode.season_number} E{episode.episode_number}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm text-secondary">
                    {formatRelativeDate(episode.air_date!, today)}
                  </span>
                </ShowLink>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  )
}
