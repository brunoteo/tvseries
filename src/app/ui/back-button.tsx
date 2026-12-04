'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BackIcon } from './icons'
import { navigationState } from './navigation-state'

export function BackButton({ fallback = '/' }: { fallback?: string }) {
  const router = useRouter()

  return (
    <Link
      href={fallback}
      aria-label="Back"
      onClick={(event) => {
        if (!navigationState.movedInApp) return
        event.preventDefault()
        router.back()
      }}
      className="pressable flex size-11 items-center justify-center rounded-full bg-canvas/70 text-primary backdrop-blur-md"
    >
      <BackIcon />
    </Link>
  )
}
