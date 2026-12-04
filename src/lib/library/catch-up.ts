import { hasAired } from '@/lib/date/date'
import { orderKey } from './episode-order'
import type { Episode } from './types'

export function findPriorUnwatched(
  episodes: Episode[],
  watchedIds: Set<string>,
  before: { seasonNumber: number; episodeNumber: number },
  today: string,
): Episode[] {
  const boundary = orderKey({
    season_number: before.seasonNumber,
    episode_number: before.episodeNumber,
  })

  return episodes
    .filter(
      (episode) =>
        episode.season_number > 0 &&
        orderKey(episode) < boundary &&
        hasAired(episode.air_date, today) &&
        !watchedIds.has(episode.id),
    )
    .sort((a, b) => orderKey(a) - orderKey(b))
}
