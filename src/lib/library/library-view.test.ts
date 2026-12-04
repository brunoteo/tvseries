import { describe, it, expect } from 'vitest'
import { countByFilter, filterAndSort } from './library-view'
import type { ShowWithProgress } from './list-shows'
import type { Show } from './types'

function item(overrides: Partial<Show>, watched = 0, total = 10): ShowWithProgress {
  return {
    show: {
      id: overrides.name ?? 'id',
      name: 'Show',
      watch_status: 'watching',
      is_favourite: false,
      added_at: '2026-01-01T00:00:00Z',
      vote_average: null,
      ...overrides,
    } as Show,
    progress: { watched, total },
  }
}

const items = [
  item({ name: 'Zeta', added_at: '2026-03-01T00:00:00Z', vote_average: 7 }, 5),
  item({ name: 'Élite', added_at: '2026-01-01T00:00:00Z', is_favourite: true, vote_average: 9 }, 1),
  item({ name: 'Alpha', added_at: '2026-02-01T00:00:00Z', watch_status: 'dropped' }, 9),
]
const names = (list: ShowWithProgress[]) => list.map(({ show }) => show.name)

describe('countByFilter', () => {
  it('counts every status and the favourites', () => {
    expect(countByFilter(items)).toEqual({
      all: 3,
      watching: 2,
      plan_to_watch: 0,
      completed: 0,
      dropped: 1,
      favourite: 1,
    })
  })
})

describe('filterAndSort', () => {
  it('filters by status and by favourite', () => {
    expect(names(filterAndSort(items, { filter: 'dropped', query: '', sort: 'added' }))).toEqual(['Alpha'])
    expect(names(filterAndSort(items, { filter: 'favourite', query: '', sort: 'added' }))).toEqual(['Élite'])
  })

  it('matches names ignoring case, accents and outer spaces', () => {
    expect(names(filterAndSort(items, { filter: 'all', query: ' elite ', sort: 'added' }))).toEqual(['Élite'])
  })

  it('sorts by each criterion without changing the input', () => {
    const before = names(items)
    expect(names(filterAndSort(items, { filter: 'all', query: '', sort: 'added' }))).toEqual(['Zeta', 'Alpha', 'Élite'])
    expect(names(filterAndSort(items, { filter: 'all', query: '', sort: 'name' }))).toEqual(['Alpha', 'Élite', 'Zeta'])
    expect(names(filterAndSort(items, { filter: 'all', query: '', sort: 'rating' }))).toEqual(['Élite', 'Zeta', 'Alpha'])
    expect(names(filterAndSort(items, { filter: 'all', query: '', sort: 'progress' }))).toEqual(['Alpha', 'Zeta', 'Élite'])
    expect(names(items)).toEqual(before)
  })
})
