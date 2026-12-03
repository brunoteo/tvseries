'use client'

import Link from 'next/link'
import { useState } from 'react'
import { signOut } from '../login/actions'
import { useRefreshAll } from '../refresh-all-context'
import { ChartIcon, RefreshIcon, SignOutIcon } from '../ui/icons'
import { Sheet, SheetAction } from '../ui/sheet'

export function AccountMenu({ userEmail }: { userEmail: string | null }) {
  const [open, setOpen] = useState(false)
  const { startRefreshAll, status } = useRefreshAll()

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Account"
        className="pressable flex size-11 items-center justify-center rounded-full bg-gold font-serif text-lg text-ink"
      >
        {(userEmail?.[0] ?? '?').toUpperCase()}
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="Account">
        {userEmail ? <p className="pb-2 text-sm text-muted">{userEmail}</p> : null}
        <Link
          href="/stats"
          className="flex min-h-13 items-center gap-3.5 text-base text-primary"
        >
          <ChartIcon />
          Stats
        </Link>
        <SheetAction
          icon={<RefreshIcon />}
          disabled={status === 'running'}
          onClick={() => {
            setOpen(false)
            startRefreshAll()
          }}
        >
          {status === 'running' ? 'Refreshing shows' : 'Refresh all shows'}
        </SheetAction>
        <form action={signOut}>
          <SheetAction type="submit" icon={<SignOutIcon />}>
            Sign out
          </SheetAction>
        </form>
      </Sheet>
    </>
  )
}
