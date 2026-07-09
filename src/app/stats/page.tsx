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
    month: 'short',
    timeZone: 'UTC',
  })
}

export default async function StatsPage() {
  const supabase = await createClient()
  const stats = await getLibraryStats(supabase)

  if (stats.totalShows === 0) {
    return (
      <main className="flex flex-col gap-5 px-6 pt-4">
        <h1 className="font-serif text-[32px] text-primary">Stats</h1>
        <p className="text-sm text-body">Add a show to see your stats.</p>
      </main>
    )
  }

  const maxGenreCount = stats.genreBreakdown[0]?.count ?? 0
  const maxMonthlyCount = Math.max(...stats.monthlyActivity.map((entry) => entry.count), 1)

  return (
    <main className="flex flex-col gap-8 px-6 pt-4">
      <h1 className="font-serif text-[32px] text-primary">Stats</h1>

      <section className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-surface-strong p-4">
          <p className="font-serif text-2xl text-primary">{stats.totalShows}</p>
          <p className="mt-0.5 text-[11px] text-muted">Shows</p>
        </div>
        <div className="rounded-2xl bg-surface-strong p-4">
          <p className="font-serif text-2xl text-primary">{stats.totalWatchedEpisodes}</p>
          <p className="mt-0.5 text-[11px] text-muted">Episodes watched</p>
        </div>
        <div className="rounded-2xl bg-surface-strong p-4">
          <p className="font-serif text-2xl text-primary">
            {formatWatchTime(stats.totalWatchMinutes)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">Time watched</p>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs tracking-[0.14em] text-muted uppercase">By status</h2>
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
            <p key={status} className="text-[11px] text-muted">
              {STATUS_LABEL[status]} · {stats.statusBreakdown[status]}
            </p>
          ))}
        </div>
      </section>

      {stats.genreBreakdown.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xs tracking-[0.14em] text-muted uppercase">Top genres</h2>
          <div className="flex flex-col gap-2.5">
            {stats.genreBreakdown.map(({ genre, count }) => (
              <div key={genre} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between">
                  <p className="text-sm text-secondary">{genre}</p>
                  <p className="text-[11px] text-muted">{count}</p>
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
          <h2 className="text-xs tracking-[0.14em] text-muted uppercase">
            Activity, last 12 months
          </h2>
          <div className="flex h-24 items-end gap-1.5">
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
                  <p className="text-[9px] text-faint">{formatMonthLabel(month)}</p>
                </div>
              )
            })}
          </div>
        </section>
      ) : null}
    </main>
  )
}
