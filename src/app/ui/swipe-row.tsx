'use client'

import { useEffect, useRef, type ReactNode } from 'react'

const ACTIVATE_RATIO = 0.8
const COMMIT_RATIO = 0.2

/**
 * A list row that runs `onSwipe` when pulled to the right. Built on native scroll
 * snapping, so the browser supplies momentum and snap-back. Swiping is only a
 * shortcut: the row must also hold a button for the same action.
 */
export function SwipeRow({
  enabled,
  onSwipe,
  className = '',
  children,
}: {
  enabled: boolean
  onSwipe: () => void
  className?: string
  children: ReactNode
}) {
  const rowRef = useRef<HTMLLIElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const onSwipeRef = useRef(onSwipe)

  useEffect(() => {
    onSwipeRef.current = onSwipe
  })

  useEffect(() => {
    const row = rowRef.current
    const track = trackRef.current
    const content = contentRef.current
    if (!enabled || !row || !track || !content) return

    // Set only once this effect runs, so the row can't be swiped before it works.
    row.setAttribute('data-swipe', '')
    const placeAtRest = () => {
      track.scrollLeft = track.clientWidth
    }
    const needsPlacement = !CSS.supports('scroll-initial-target', 'nearest')
    if (needsPlacement) placeAtRest()
    // Some browsers reset a snap container's position when it resizes.
    const resizeObserver = needsPlacement ? new ResizeObserver(placeAtRest) : null
    resizeObserver?.observe(track)

    let committed = false
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)
        if (!entry?.rootBounds) return
        const ratio = entry.intersectionRatio
        row.toggleAttribute('data-activating', ratio < ACTIVATE_RATIO)
        if (ratio >= 0.99) committed = false
        if (ratio < COMMIT_RATIO && !committed) {
          committed = true
          onSwipeRef.current()
        }
      },
      { root: track, threshold: [COMMIT_RATIO, ACTIVATE_RATIO, 0.99] },
    )
    observer.observe(content)

    // A released swipe snaps to the action side: bring the row back once it settles.
    let settleTimer: ReturnType<typeof setTimeout> | undefined
    const settle = () => {
      if (track.scrollLeft >= track.clientWidth - 1) return
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
      track.scrollTo({ left: track.clientWidth, behavior: reduce ? 'instant' : 'smooth' })
    }
    const hasScrollEnd = 'onscrollend' in window
    const onScroll = () => {
      clearTimeout(settleTimer)
      settleTimer = setTimeout(settle, 150)
    }
    if (hasScrollEnd) track.addEventListener('scrollend', settle)
    else track.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      observer.disconnect()
      resizeObserver?.disconnect()
      clearTimeout(settleTimer)
      track.removeEventListener('scrollend', settle)
      track.removeEventListener('scroll', onScroll)
      row.removeAttribute('data-swipe')
      row.removeAttribute('data-activating')
    }
  }, [enabled])

  return (
    <li ref={rowRef} className="swipe-row border-b border-border-soft last:border-b-0">
      <div ref={trackRef} className="swipe-track">
        <div ref={contentRef} className={`swipe-content ${className}`}>
          {children}
        </div>
      </div>
    </li>
  )
}
