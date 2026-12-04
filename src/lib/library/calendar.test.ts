import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { getCalendar } from './calendar'
import { setWatchStatus } from './watch-status'
import { toggleEpisodeWatched } from './watched-episodes'
import type { NewShowInput } from './types'

function show(tmdbId: number, airDates: string[]): NewShowInput {
  return {
    tmdbId,
    name: `Show ${tmdbId}`,
    overview: null,
    posterPath: null,
    backdropPath: null,
    status: 'Returning Series',
    firstAirDate: null,
    genres: [],
    episodes: airDates.map((airDate, index) => ({
      tmdbEpisodeId: tmdbId * 100 + index,
      seasonNumber: 1,
      episodeNumber: index + 1,
      name: `E${index + 1}`,
      overview: null,
      airDate,
      stillPath: null,
      runtime: 30,
    })),
  }
}

describe('getCalendar', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns only episodes in the range, oldest first, with their watched flag', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup
    const added = await addShow(
      testUser.supabase,
      show(950, ['2026-01-01', '2026-01-10', '2026-01-12', '2026-02-01']),
    )
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id, episode_number')
      .eq('show_id', added.id)
    await toggleEpisodeWatched(
      testUser.supabase,
      episodes!.find((episode) => episode.episode_number === 2)!.id,
      true,
    )

    const result = await getCalendar(testUser.supabase, { from: '2026-01-05', to: '2026-01-20' })

    expect(result.map((item) => [item.episode.name, item.watched])).toEqual([
      ['E2', true],
      ['E3', false],
    ])
    expect(result[0].show.name).toBe('Show 950')
  })

  it('leaves dropped shows out', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup
    const added = await addShow(testUser.supabase, show(951, ['2026-01-10']))
    await setWatchStatus(testUser.supabase, added.id, 'dropped')

    expect(
      await getCalendar(testUser.supabase, { from: '2026-01-05', to: '2026-01-20' }),
    ).toEqual([])
  })
})
