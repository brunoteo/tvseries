'use client'

import Link from 'next/link'
import { ViewTransition, type ReactNode } from 'react'
import { rememberShow, type ShowPreview } from './show-preview'

/** A link to a show that lets its loading screen start from the poster just tapped. */
export function ShowLink({
  show,
  className,
  children,
  ...rest
}: {
  show: ShowPreview
  className?: string
  children: ReactNode
  'aria-label'?: string
}) {
  return (
    <Link
      href={`/show/${show.tmdbId}`}
      onClick={() => rememberShow(show)}
      className={className}
      {...rest}
    >
      {children}
    </Link>
  )
}

/** Use at most once per show on a screen: the name must be unique. */
export function PosterTransition({
  tmdbId,
  children,
}: {
  tmdbId: number
  children: ReactNode
}) {
  return (
    <ViewTransition name={`poster-${tmdbId}`} share="poster" default="none">
      {children}
    </ViewTransition>
  )
}
