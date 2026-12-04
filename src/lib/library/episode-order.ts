export function orderKey(episode: { season_number: number; episode_number: number }): number {
  return episode.season_number * 100000 + episode.episode_number
}
