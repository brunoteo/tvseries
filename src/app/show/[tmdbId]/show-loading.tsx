'use client'

import { useParams } from 'next/navigation'
import { ShowHeader } from './show-header'
import { recallShow } from '../../ui/show-preview'

/** Starts from the poster and name of the show just tapped, when there is one. */
export function ShowLoading() {
  const { tmdbId } = useParams<{ tmdbId: string }>()
  const preview = recallShow(Number(tmdbId))

  return (
    <main aria-busy="true">
      <ShowHeader
        tmdbId={Number(tmdbId)}
        name={preview?.name ?? null}
        posterPath={preview?.posterPath ?? null}
        backdropPath={null}
      />
      <div className="flex flex-col gap-4 px-5 pt-5">
        <div className="skeleton h-32 rounded-3xl" />
        <div className="skeleton h-12 rounded-2xl" />
        <div className="skeleton h-16 rounded-2xl" />
        <div className="skeleton h-16 rounded-2xl" />
      </div>
    </main>
  )
}
