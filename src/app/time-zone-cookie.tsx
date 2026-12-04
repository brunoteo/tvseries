'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { TIME_ZONE_COOKIE } from '@/lib/date/date'

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

/** Tells the server the browser's time zone, so "today" is the user's day. */
export function TimeZoneCookie() {
  const router = useRouter()

  useEffect(() => {
    const entry = `${TIME_ZONE_COOKIE}=${Intl.DateTimeFormat().resolvedOptions().timeZone}`
    if (document.cookie.split('; ').includes(entry)) return
    document.cookie = `${entry}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`
    router.refresh()
  }, [router])

  return null
}
