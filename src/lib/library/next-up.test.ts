import { describe, it, expect } from 'vitest'
import { findNextUp } from './next-up'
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

describe('findNextUp', () => {
  it('returns the earliest aired unwatched episode, ignoring specials', () => {
    const episodes = [
      episode({ id: 'sp', season_number: 0 }),
      episode({ id: 'e2', episode_number: 2 }),
      episode({ id: 'e1', episode_number: 1 }),
    ]
    expect(findNextUp(episodes, new Set(['e1']), today)).toEqual({
      kind: 'watch',
      episode: episodes[1],
    })
  })

  it('returns the next dated episode when everything aired is watched', () => {
    const e1 = episode({ id: 'e1' })
    const later = episode({ id: 'e3', episode_number: 3, air_date: '2026-12-20' })
    const sooner = episode({ id: 'e2', episode_number: 2, air_date: '2026-12-10' })
    expect(findNextUp([e1, later, sooner], new Set(['e1']), today)).toEqual({
      kind: 'upcoming',
      episode: sooner,
    })
  })

  it('returns caught-up when nothing is left or dated', () => {
    const e1 = episode({ id: 'e1' })
    const tba = episode({ id: 'e2', episode_number: 2, air_date: null })
    expect(findNextUp([e1, tba], new Set(['e1']), today)).toEqual({ kind: 'caught-up' })
  })
})
