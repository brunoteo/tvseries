'use client'

import { useEffect, useRef, useState } from 'react'
import { signOut } from './login/actions'
import { useRefreshAll } from './refresh-all-context'

export function AvatarMenu({ userEmail }: { userEmail: string | null }) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const { startRefreshAll, status } = useRefreshAll()

  useEffect(() => {
    if (!open) return
    function handleClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [open])

  function handleRefreshAll() {
    if (status === 'running') return
    setOpen(false)
    startRefreshAll()
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Account menu"
        aria-expanded={open}
        className="flex h-10 w-10 items-center justify-center rounded-full font-serif text-base text-ink transition active:scale-[0.96]"
        style={{ background: 'linear-gradient(135deg, #e7b768, #8a6a2e)' }}
      >
        {(userEmail?.[0] ?? '?').toUpperCase()}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-48 overflow-hidden rounded-[13px] border border-border bg-surface-strong shadow-lg">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={status === 'running'}
            className="block w-full px-4 py-3 text-left text-sm text-primary hover:bg-white/[0.03] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {status === 'running' ? 'Refreshing shows…' : 'Refresh all shows'}
          </button>
          <form action={signOut}>
            <button
              type="submit"
              className="block w-full px-4 py-3 text-left text-sm text-primary hover:bg-white/[0.03]"
            >
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  )
}
