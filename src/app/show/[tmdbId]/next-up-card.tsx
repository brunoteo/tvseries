'use client'

import { CheckIcon } from '../../ui/icons'
import { formatRelativeDate } from '@/lib/date/date'
import type { NextUp } from '@/lib/library/next-up'
import type { Episode } from '@/lib/library/types'

const FINISHED = new Set(['Ended', 'Canceled'])

function title(episode: Episode): string {
  const code = `S${episode.season_number} E${episode.episode_number}`
  return episode.name ? `${code} ${episode.name}` : code
}

export function NextUpCard({
  nextUp,
  today,
  tmdbStatus,
  onMark,
  onOpen,
}: {
  nextUp: NextUp
  today: string
  tmdbStatus: string | null
  onMark: (episode: Episode) => void
  onOpen: (episode: Episode) => void
}) {
  if (nextUp.kind === 'caught-up') {
    return (
      <section className="rounded-3xl bg-surface-strong p-5">
        <p className="text-base text-secondary">
          {tmdbStatus && FINISHED.has(tmdbStatus)
            ? 'You’ve watched the whole show.'
            : 'You’re up to date. No new episode is dated yet.'}
        </p>
      </section>
    )
  }

  const { episode } = nextUp

  return (
    <section className="rounded-3xl bg-surface-strong p-5">
      <button
        type="button"
        onClick={() => onOpen(episode)}
        className="block min-h-11 w-full text-left"
      >
        <span className="block text-sm text-muted">
          {nextUp.kind === 'watch'
            ? 'Next episode'
            : `Airs ${formatRelativeDate(episode.air_date!, today)}`}
        </span>
        <span className="mt-0.5 block text-lg leading-snug font-semibold">{title(episode)}</span>
        {episode.runtime ? (
          <span className="block text-sm text-secondary">{episode.runtime} min</span>
        ) : null}
      </button>
      {nextUp.kind === 'watch' ? (
        <button
          type="button"
          onClick={() => onMark(episode)}
          className="pressable mt-4 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gold text-base font-semibold text-ink"
        >
          <CheckIcon />
          Mark watched
        </button>
      ) : null}
    </section>
  )
}
