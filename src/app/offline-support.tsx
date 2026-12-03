'use client'

import { useEffect } from 'react'

/** Registers the worker that shows the offline page when there is no connection. */
export function OfflineSupport() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(console.error)
  }, [])

  return null
}
