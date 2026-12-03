import { CalendarRow } from './calendar-row'
import { addDays, formatDate, formatRelativeDate } from '@/lib/date/date'
import { getToday } from '@/lib/date/server'
import { getCalendar, type CalendarItem } from '@/lib/library/calendar'
import { createClient } from '@/lib/supabase/server'

const PAST_DAYS = 7
const FUTURE_DAYS = 60

function groupByDay(items: CalendarItem[]): [string, CalendarItem[]][] {
  const days = new Map<string, CalendarItem[]>()
  for (const item of items) {
    const day = item.episode.air_date!
    days.set(day, [...(days.get(day) ?? []), item])
  }
  return Array.from(days)
}

export default async function CalendarPage() {
  const today = await getToday()
  const supabase = await createClient()
  const items = await getCalendar(supabase, {
    from: addDays(today, -PAST_DAYS),
    to: addDays(today, FUTURE_DAYS),
  })

  const missed = items.filter(
    ({ show, episode, watched }) =>
      episode.air_date! < today && !watched && show.watch_status === 'watching',
  )
  const days = groupByDay(items.filter(({ episode }) => episode.air_date! >= today))

  return (
    <main className="page flex flex-col gap-7">
      <h1 className="font-serif text-4xl">Calendar</h1>

      {missed.length === 0 && days.length === 0 ? (
        <p className="text-base text-secondary">
          No episodes dated in the next {FUTURE_DAYS} days. Refresh your shows from the account menu
          to check for new dates.
        </p>
      ) : null}

      {missed.length > 0 ? (
        <section>
          <h2 className="text-lg font-semibold">Aired this week, not watched</h2>
          <ul>
            {missed.map((item) => (
              <CalendarRow
                key={item.episode.id}
                item={item}
                when={formatRelativeDate(item.episode.air_date!, today)}
                canMark
              />
            ))}
          </ul>
        </section>
      ) : null}

      {days.map(([day, dayItems]) => {
        const relative = formatRelativeDate(day, today)
        const date = formatDate(day, today)
        return (
          <section key={day}>
            <h2 className="flex items-baseline gap-2 text-lg font-semibold">
              {relative}
              {relative === date ? null : (
                <span className="text-sm font-normal text-muted">{date}</span>
              )}
            </h2>
            <ul>
              {dayItems.map((item) => (
                <CalendarRow key={item.episode.id} item={item} canMark={day === today} />
              ))}
            </ul>
          </section>
        )
      })}
    </main>
  )
}
