import type { Episode } from './types'

function orderKey(episode: { season_number: number; episode_number: number }): number {
  return episode.season_number * 100000 + episode.episode_number
}

export function findPriorUnwatched(
  episodes: Episode[],
  watchedIds: Set<string>,
  before: { seasonNumber: number; episodeNumber: number },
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
        !watchedIds.has(episode.id),
    )
    .sort((a, b) => orderKey(a) - orderKey(b))
}
