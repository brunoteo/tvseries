import type { LibraryFilter, ShowWithProgress } from './list-shows'

export type LibraryTab = LibraryFilter | 'all'
export type LibrarySort = 'added' | 'name' | 'progress' | 'rating'

export function isLibraryTab(value: string | null | undefined): value is LibraryTab {
  return (
    value === 'all' ||
    value === 'watching' ||
    value === 'plan_to_watch' ||
    value === 'completed' ||
    value === 'dropped' ||
    value === 'favourite'
  )
}

export function isLibrarySort(value: string | null | undefined): value is LibrarySort {
  return value === 'added' || value === 'name' || value === 'progress' || value === 'rating'
}

function matchesTab({ show }: ShowWithProgress, tab: LibraryTab): boolean {
  if (tab === 'all') return true
  if (tab === 'favourite') return show.is_favourite
  return show.watch_status === tab
}

export function countByFilter(items: ShowWithProgress[]): Record<LibraryTab, number> {
  const count = (tab: LibraryTab) => items.filter((item) => matchesTab(item, tab)).length
  return {
    all: count('all'),
    watching: count('watching'),
    plan_to_watch: count('plan_to_watch'),
    completed: count('completed'),
    dropped: count('dropped'),
    favourite: count('favourite'),
  }
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase()
}

function progressRatio({ progress }: ShowWithProgress): number {
  return progress.total > 0 ? progress.watched / progress.total : 0
}

const COMPARE: Record<LibrarySort, (a: ShowWithProgress, b: ShowWithProgress) => number> = {
  added: (a, b) => b.show.added_at.localeCompare(a.show.added_at),
  name: (a, b) => a.show.name.localeCompare(b.show.name, 'en'),
  progress: (a, b) => progressRatio(b) - progressRatio(a),
  rating: (a, b) => (b.show.vote_average ?? -1) - (a.show.vote_average ?? -1),
}

export function filterAndSort(
  items: ShowWithProgress[],
  { filter, query, sort }: { filter: LibraryTab; query: string; sort: LibrarySort },
): ShowWithProgress[] {
  const needle = normalize(query)
  return items
    .filter((item) => matchesTab(item, filter))
    .filter((item) => needle === '' || normalize(item.show.name).includes(needle))
    .sort(COMPARE[sort])
}
