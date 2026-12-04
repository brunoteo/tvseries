import { BackButton } from '../ui/back-button'
import { getTimeZone } from '@/lib/date/server'
import { getLibraryStats } from '@/lib/library/stats'
import type { WatchStatus } from '@/lib/library/types'
import { createClient } from '@/lib/supabase/server'

const STATUS_ORDER: WatchStatus[] = ['watching', 'plan_to_watch', 'completed', 'dropped']

const STATUS_LABEL: Record<WatchStatus, string> = {
  watching: 'Watching',
  plan_to_watch: 'Plan to watch',
  completed: 'Completed',
  dropped: 'Dropped',
}

const STATUS_BAR_CLASS: Record<WatchStatus, string> = {
  watching: 'bg-gold',
  completed: 'bg-gold/75',
  plan_to_watch: 'bg-gold/50',
  dropped: 'bg-gold/25',
}

function formatWatchTime(totalMinutes: number): string {
  const totalHours = Math.floor(totalMinutes / 60)
  const days = Math.floor(totalHours / 24)
  const hours = totalHours % 24

  if (days === 0) {
    const minutes = totalMinutes % 60
    return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`
  }

  return hours === 0 ? `${days}d` : `${days}d ${hours}h`
}

function formatMonthLabel(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleString('en-US', {
    month: 'narrow',
    timeZone: 'UTC',
  })
}

export default async function StatsPage() {
  const supabase = await createClient()
  const stats = await getLibraryStats(supabase, await getTimeZone())

  if (stats.totalShows === 0) {
    return (
      <main className="page flex flex-col gap-5">
        <div className="flex items-center gap-2">
        <div className="-ml-3">
          <BackButton />
        </div>
        <h1 className="font-serif text-4xl">Stats</h1>
      </div>
        <p className="text-base text-secondary">Add a show to see your stats.</p>
      </main>
    )
  }

  const maxGenreCount = stats.genreBreakdown[0]?.count ?? 0
  const maxMonthlyCount = Math.max(...stats.monthlyActivity.map((entry) => entry.count), 1)

  return (
    <main className="page flex flex-col gap-8">
      <div className="flex items-center gap-2">
        <div className="-ml-3">
          <BackButton />
        </div>
        <h1 className="font-serif text-4xl">Stats</h1>
      </div>

      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-surface-strong p-3.5">
          <p className="font-serif text-2xl text-primary">{stats.totalShows}</p>
          <p className="mt-0.5 text-sm text-muted">Shows</p>
        </div>
        <div className="rounded-2xl bg-surface-strong p-3.5">
          <p className="font-serif text-2xl text-primary">{stats.totalWatchedEpisodes}</p>
          <p className="mt-0.5 text-sm text-muted">Episodes</p>
        </div>
        <div className="rounded-2xl bg-surface-strong p-3.5">
          <p className="font-serif text-2xl text-primary">
            {formatWatchTime(stats.totalWatchMinutes)}
          </p>
          <p className="mt-0.5 text-sm text-muted">Watched</p>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">By status</h2>
        <div className="flex h-2 overflow-hidden rounded-full bg-border-soft">
          {STATUS_ORDER.map((status) => {
            const count = stats.statusBreakdown[status]
            const widthPercent = (count / stats.totalShows) * 100
            if (widthPercent === 0) return null
            return (
              <div
                key={status}
                className={STATUS_BAR_CLASS[status]}
                style={{ width: `${widthPercent}%` }}
              />
            )
          })}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {STATUS_ORDER.filter((status) => stats.statusBreakdown[status] > 0).map((status) => (
            <p key={status} className="text-sm text-muted">
              <span aria-hidden="true" className={`mr-1.5 inline-block size-2.5 rounded-full ${STATUS_BAR_CLASS[status]}`} />
              {STATUS_LABEL[status]} {stats.statusBreakdown[status]}
            </p>
          ))}
        </div>
      </section>

      {stats.genreBreakdown.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Top genres</h2>
          <div className="flex flex-col gap-2.5">
            {stats.genreBreakdown.map(({ genre, count }) => (
              <div key={genre} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between">
                  <p className="text-sm text-secondary">{genre}</p>
                  <p className="text-sm text-muted">{count}</p>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-border-soft">
                  <div
                    className="h-full rounded-full bg-gold"
                    style={{ width: `${(count / maxGenreCount) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {stats.totalWatchedEpisodes > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Episodes per month</h2>
          <p className="text-sm text-muted">Last 12 months, busiest {maxMonthlyCount}</p>
          <div className="flex h-28 items-end gap-1.5">
            {stats.monthlyActivity.map(({ month, count }) => {
              const heightPercent =
                count === 0 ? 2 : Math.max(4, (count / maxMonthlyCount) * 100)
              return (
                <div key={month} className="flex h-full flex-1 flex-col items-center gap-1.5">
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className={`w-full rounded-t-sm ${count === 0 ? 'bg-gold/25' : 'bg-gold'}`}
                      style={{ height: `${heightPercent}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted">
                    <span aria-hidden="true">{formatMonthLabel(month)}</span>
                    <span className="sr-only">
                      {month}: {count}
                    </span>
                  </p>
                </div>
              )
            })}
          </div>
        </section>
      ) : null}
    </main>
  )
}
