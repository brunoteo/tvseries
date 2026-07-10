import Link from 'next/link'
import { getContinueWatching } from '@/lib/library/continue-watching'
import { getRecentlyAired } from '@/lib/library/recently-aired'
import { getUpcomingAired } from '@/lib/library/upcoming-aired'
import { createClient } from '@/lib/supabase/server'
import { tmdbImageUrl } from '@/lib/tmdb/image'
import { ContinueWatchingHero, ContinueWatchingThumb } from './continue-watching-card'
import { AvatarMenu } from './avatar-menu'

function getGreeting(date: Date): string {
  const hour = date.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function getStatLine(inProgressCount: number, newEpisodesCount: number): string {
  const showsWord = inProgressCount === 1 ? 'show' : 'shows'
  const episodesWord = newEpisodesCount === 1 ? 'episode' : 'episodes'

  if (inProgressCount > 0 && newEpisodesCount > 0) {
    return `${inProgressCount} in progress · ${newEpisodesCount} new ${episodesWord}`
  }
  if (inProgressCount > 0) {
    return `${inProgressCount} ${showsWord} in progress`
  }
  if (newEpisodesCount > 0) {
    return `${newEpisodesCount} new ${episodesWord} aired`
  }
  return 'All caught up'
}

export default async function Home() {
  const supabase = await createClient()

  const [
    {
      data: { user },
    },
    continueWatching,
    upcomingAired,
    recentlyAired,
  ] = await Promise.all([
    supabase.auth.getUser(),
    getContinueWatching(supabase),
    getUpcomingAired(supabase),
    getRecentlyAired(supabase),
  ])

  const [hero, ...rest] = continueWatching
  const visibleRest = rest.slice(0, 4)
  const statLine = getStatLine(continueWatching.length, recentlyAired.length)

  return (
    <main className="flex flex-col gap-8 px-6 pt-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted">{getGreeting(new Date())}</p>
          <p className="mt-0.5 text-xs text-faint">{statLine}</p>
        </div>
        <AvatarMenu userEmail={user?.email ?? null} />
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs tracking-[0.14em] text-muted uppercase">
          Continue watching
        </h2>
        {hero ? (
          <div className="flex flex-col gap-3">
            <ContinueWatchingHero show={hero.show} nextEpisode={hero.nextEpisode} />
            {visibleRest.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {visibleRest.map(({ show, nextEpisode }) => (
                  <ContinueWatchingThumb
                    key={show.id}
                    show={show}
                    nextEpisode={nextEpisode}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-body">
            Nothing to continue — mark a show as Watching to see it here.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs tracking-[0.14em] text-muted uppercase">
          Upcoming
        </h2>
        {upcomingAired.length === 0 ? (
          <p className="text-sm text-body">Nothing airing in the next two weeks.</p>
        ) : (
          <ul className="flex flex-col">
            {upcomingAired.map(({ show, episode }) => {
              const thumbUrl = tmdbImageUrl(show.poster_path, 'w200')
              return (
                <li key={episode.id} className="border-b border-border-soft last:border-b-0">
                  <Link href={`/show/${show.tmdb_id}`} className="flex items-center gap-3.5 py-2.5">
                    <div
                      className="poster-fallback h-11 w-11 shrink-0 overflow-hidden rounded-[10px] bg-cover bg-center"
                      style={thumbUrl ? { backgroundImage: `url(${thumbUrl})` } : undefined}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-primary">
                        {show.name}{' '}
                        <span className="font-normal text-faint">
                          · S{episode.season_number} E{episode.episode_number}
                        </span>
                      </p>
                      <p className="truncate text-xs text-muted">{episode.name ?? 'Untitled'}</p>
                    </div>
                    <span className="shrink-0 text-xs text-muted">{episode.air_date}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs tracking-[0.14em] text-muted uppercase">
          Recently aired
        </h2>
        {recentlyAired.length === 0 ? (
          <p className="text-sm text-body">Nothing aired in the last two weeks.</p>
        ) : (
          <ul className="flex flex-col">
            {recentlyAired.map(({ show, episode }) => {
              const thumbUrl = tmdbImageUrl(show.poster_path, 'w200')
              return (
                <li key={episode.id} className="border-b border-border-soft last:border-b-0">
                  <Link href={`/show/${show.tmdb_id}`} className="flex items-center gap-3.5 py-2.5">
                    <div
                      className="poster-fallback h-11 w-11 shrink-0 overflow-hidden rounded-[10px] bg-cover bg-center"
                      style={thumbUrl ? { backgroundImage: `url(${thumbUrl})` } : undefined}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-primary">
                        {show.name}{' '}
                        <span className="font-normal text-faint">
                          · S{episode.season_number} E{episode.episode_number}
                        </span>
                      </p>
                      <p className="truncate text-xs text-muted">{episode.name ?? 'Untitled'}</p>
                    </div>
                    <span className="shrink-0 text-xs text-muted">{episode.air_date}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </main>
  )
}
