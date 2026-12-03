import { hasAired } from '@/lib/date/date'
import { orderKey } from './episode-order'
import type { Episode } from './types'

export type NextUp =
  | { kind: 'watch'; episode: Episode }
  | { kind: 'upcoming'; episode: Episode }
  | { kind: 'caught-up' }

export function findNextUp(
  episodes: Episode[],
  watchedIds: Set<string>,
  today: string,
): NextUp {
  const regular = episodes.filter((episode) => episode.season_number > 0)

  const [toWatch] = regular
    .filter((episode) => hasAired(episode.air_date, today) && !watchedIds.has(episode.id))
    .sort((a, b) => orderKey(a) - orderKey(b))
  if (toWatch) return { kind: 'watch', episode: toWatch }

  const [upcoming] = regular
    .filter((episode) => episode.air_date !== null && episode.air_date > today)
    .sort((a, b) => a.air_date!.localeCompare(b.air_date!) || orderKey(a) - orderKey(b))
  if (upcoming) return { kind: 'upcoming', episode: upcoming }

  return { kind: 'caught-up' }
}
