import { describe, it, expect } from 'vitest'
import { findPriorUnwatched } from './catch-up'
import type { Episode } from './types'

function episode(overrides: Partial<Episode>): Episode {
  return {
    id: 'ep-default',
    show_id: 'show-1',
    user_id: 'user-1',
    tmdb_episode_id: 0,
    season_number: 1,
    episode_number: 1,
    name: null,
    overview: null,
    air_date: '2020-01-01',
    still_path: null,
    runtime: null,
    vote_average: null,
    vote_count: null,
    ...overrides,
  }
}

const today = '2026-12-03'

describe('findPriorUnwatched', () => {
  it('returns empty when no episode airs before the target', () => {
    const episodes = [episode({ id: 'e1', season_number: 1, episode_number: 1 })]
    const result = findPriorUnwatched(episodes, new Set(), {
      seasonNumber: 1,
      episodeNumber: 1,
    }, today)
    expect(result).toEqual([])
  })

  it('returns empty when all prior episodes are already watched', () => {
    const episodes = [
      episode({ id: 'e1', season_number: 1, episode_number: 1 }),
      episode({ id: 'e2', season_number: 1, episode_number: 2 }),
    ]
    const result = findPriorUnwatched(episodes, new Set(['e1']), {
      seasonNumber: 1,
      episodeNumber: 2,
    }, today)
    expect(result).toEqual([])
  })

  it('returns unwatched episodes ordered before the target, across seasons', () => {
    const e1 = episode({ id: 'e1', season_number: 1, episode_number: 1 })
    const e2 = episode({ id: 'e2', season_number: 1, episode_number: 2 })
    const e3 = episode({ id: 'e3', season_number: 2, episode_number: 1 })
    const result = findPriorUnwatched([e1, e2, e3], new Set(), {
      seasonNumber: 2,
      episodeNumber: 1,
    }, today)
    expect(result.map((ep) => ep.id)).toEqual(['e1', 'e2'])
  })

  it('excludes specials (season 0) from prior-unwatched results', () => {
    const special = episode({ id: 'sp1', season_number: 0, episode_number: 1 })
    const s1e2 = episode({ id: 'e2', season_number: 1, episode_number: 2 })
    const result = findPriorUnwatched([special, s1e2], new Set(), {
      seasonNumber: 1,
      episodeNumber: 3,
    }, today)
    expect(result.map((ep) => ep.id)).toEqual(['e2'])
  })

  it('excludes episodes at or after the target position', () => {
    const e1 = episode({ id: 'e1', season_number: 1, episode_number: 1 })
    const e2 = episode({ id: 'e2', season_number: 1, episode_number: 2 })
    const e3 = episode({ id: 'e3', season_number: 1, episode_number: 3 })
    const result = findPriorUnwatched([e1, e2, e3], new Set(), {
      seasonNumber: 1,
      episodeNumber: 2,
    }, today)
    expect(result.map((ep) => ep.id)).toEqual(['e1'])
  })

  it('excludes episodes that have not aired yet or have no date', () => {
    const aired = episode({ id: 'e1', episode_number: 1 })
    const future = episode({ id: 'e2', episode_number: 2, air_date: '2099-01-01' })
    const unknown = episode({ id: 'e3', episode_number: 3, air_date: null })
    const result = findPriorUnwatched(
      [aired, future, unknown],
      new Set(),
      { seasonNumber: 1, episodeNumber: 4 },
      today,
    )
    expect(result.map((ep) => ep.id)).toEqual(['e1'])
  })
})
