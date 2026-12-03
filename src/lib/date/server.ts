import { cookies } from 'next/headers'
import { resolveTimeZone, TIME_ZONE_COOKIE, todayIn } from './date'

/** The user's current calendar day, from the time zone cookie set by the browser. */
export async function getToday(): Promise<string> {
  const cookieStore = await cookies()
  return todayIn(resolveTimeZone(cookieStore.get(TIME_ZONE_COOKIE)?.value))
}
