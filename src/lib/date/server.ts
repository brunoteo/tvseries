import { cookies } from 'next/headers'
import { resolveTimeZone, TIME_ZONE_COOKIE, todayIn } from './date'

/** The user's time zone, from the cookie set by the browser; UTC until it is set. */
export async function getTimeZone(): Promise<string> {
  const cookieStore = await cookies()
  return resolveTimeZone(cookieStore.get(TIME_ZONE_COOKIE)?.value)
}

/** The user's current calendar day. */
export async function getToday(): Promise<string> {
  return todayIn(await getTimeZone())
}
