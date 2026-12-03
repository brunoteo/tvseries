'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { CalendarIcon, HomeIcon, LibraryIcon, SearchIcon } from './ui/icons'
import { navigationState } from './ui/navigation-state'

const TABS = [
  { href: '/', label: 'Home', Icon: HomeIcon },
  { href: '/library', label: 'Library', Icon: LibraryIcon },
  { href: '/calendar', label: 'Calendar', Icon: CalendarIcon },
  { href: '/search', label: 'Search', Icon: SearchIcon },
]

export function TabBar() {
  const pathname = usePathname()
  const firstPathname = useRef(pathname)

  useEffect(() => {
    if (pathname !== firstPathname.current) navigationState.movedInApp = true
  }, [pathname])

  if (pathname === '/login') return null

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border-soft bg-canvas pb-[env(safe-area-inset-bottom)]"
      style={{ viewTransitionName: 'tab-bar' }}
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map(({ href, label, Icon }) => {
          const isActive = href === '/' ? pathname === '/' : pathname.startsWith(href)
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={isActive ? 'page' : undefined}
                className={`pressable flex min-h-15 flex-col items-center justify-center gap-1 text-xs ${
                  isActive ? 'font-medium text-gold' : 'text-muted'
                }`}
              >
                <Icon size={22} />
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
