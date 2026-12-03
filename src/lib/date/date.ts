const DAY_MS = 24 * 60 * 60 * 1000

/** Cookie holding the browser's IANA time zone, so the server knows the user's "today". */
export const TIME_ZONE_COOKIE = 'tz'

export function resolveTimeZone(value: string | undefined): string {
  if (!value) return 'UTC'
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return value
  } catch {
    return 'UTC'
  }
}

/** The calendar day (YYYY-MM-DD) in `timeZone`. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function toUtc(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`)
}

export function addDays(isoDate: string, days: number): string {
  return new Date(toUtc(isoDate).getTime() + days * DAY_MS).toISOString().slice(0, 10)
}

export function hasAired(airDate: string | null, today: string): boolean {
  return airDate !== null && airDate <= today
}

export function formatDate(isoDate: string, today: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: isoDate.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
    timeZone: 'UTC',
  }).format(toUtc(isoDate))
}

export function formatRelativeDate(isoDate: string, today: string): string {
  const days = Math.round((toUtc(isoDate).getTime() - toUtc(today).getTime()) / DAY_MS)

  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  if (days > 1 && days < 7) {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(
      toUtc(isoDate),
    )
  }
  if (days < 0 && days > -7) return `${-days} days ago`
  return formatDate(isoDate, today)
}
