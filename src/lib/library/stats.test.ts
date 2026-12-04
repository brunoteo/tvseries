import { describe, it, expect, afterEach } from 'vitest'
import { createTestUserClient } from './test-helpers'
import { addShow } from './add-show'
import { setWatchStatus } from './watch-status'
import { toggleEpisodeWatched } from './watched-episodes'
import { getLibraryStats } from './stats'
import type { NewShowInput } from './types'

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

function showWithEpisodes(
  tmdbId: number,
  genres: string[],
  episodes: NewShowInput['episodes'],
): NewShowInput {
  return {
    tmdbId,
    name: `Stats Show ${tmdbId}`,
    overview: null,
    posterPath: null,
    backdropPath: null,
    status: 'Ended',
    firstAirDate: '2020-01-01',
    genres,
    episodes,
  }
}

describe('getLibraryStats', () => {
  let cleanup: (() => Promise<void>) | undefined

  afterEach(async () => {
    await cleanup?.()
    cleanup = undefined
  })

  it('returns all-zero stats for an empty library', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.totalShows).toBe(0)
    expect(stats.totalWatchedEpisodes).toBe(0)
    expect(stats.totalWatchMinutes).toBe(0)
    expect(stats.statusBreakdown).toEqual({
      watching: 0,
      plan_to_watch: 0,
      completed: 0,
      dropped: 0,
    })
    expect(stats.genreBreakdown).toEqual([])
    expect(stats.monthlyActivity).toHaveLength(12)
    expect(stats.monthlyActivity.every((entry) => entry.count === 0)).toBe(true)
  })

  it('excludes season 0 specials from watched-episode count and minutes', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(
      testUser.supabase,
      showWithEpisodes(900, [], [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 0,
          episodeNumber: 1,
          name: 'Special',
          overview: null,
          airDate: '2020-01-01',
          stillPath: null,
          runtime: 10,
        },
        {
          tmdbEpisodeId: 2,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'S1E1',
          overview: null,
          airDate: '2020-02-01',
          stillPath: null,
          runtime: 30,
        },
      ]),
    )
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id, season_number')
      .eq('show_id', show.id)

    for (const episode of episodes!) {
      await toggleEpisodeWatched(testUser.supabase, episode.id, true)
    }

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.totalWatchedEpisodes).toBe(1)
    expect(stats.totalWatchMinutes).toBe(30)
  })

  it('sums only non-null runtimes but counts every watched episode', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(
      testUser.supabase,
      showWithEpisodes(901, [], [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'No runtime',
          overview: null,
          airDate: '2020-01-01',
          stillPath: null,
          runtime: null,
        },
        {
          tmdbEpisodeId: 2,
          seasonNumber: 1,
          episodeNumber: 2,
          name: 'Has runtime',
          overview: null,
          airDate: '2020-01-08',
          stillPath: null,
          runtime: 30,
        },
      ]),
    )
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)

    for (const episode of episodes!) {
      await toggleEpisodeWatched(testUser.supabase, episode.id, true)
    }

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.totalWatchedEpisodes).toBe(2)
    expect(stats.totalWatchMinutes).toBe(30)
  })

  it('counts genres by distinct show, capped at 5, ties broken alphabetically', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const genreSets = [
      ['Drama'],
      ['Drama'],
      ['Drama', 'Comedy'],
      ['Comedy'],
      ['Action'],
      ['Thriller'],
      ['Horror'],
      ['Mystery'],
    ]
    for (const [index, genres] of genreSets.entries()) {
      await addShow(testUser.supabase, showWithEpisodes(910 + index, genres, []))
    }

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.genreBreakdown).toEqual([
      { genre: 'Drama', count: 3 },
      { genre: 'Comedy', count: 2 },
      { genre: 'Action', count: 1 },
      { genre: 'Horror', count: 1 },
      { genre: 'Mystery', count: 1 },
    ])
  })

  it('zero-fills months with no activity and orders oldest to newest', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(
      testUser.supabase,
      showWithEpisodes(920, [], [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Old',
          overview: null,
          airDate: '2020-01-01',
          stillPath: null,
          runtime: 30,
        },
        {
          tmdbEpisodeId: 2,
          seasonNumber: 1,
          episodeNumber: 2,
          name: 'Recent',
          overview: null,
          airDate: '2020-01-08',
          stillPath: null,
          runtime: 30,
        },
      ]),
    )
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)
      .order('episode_number')

    const now = new Date()
    const twoMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 15, 12))
    const oneMonthAgoKey = monthKey(
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15)),
    )

    const { error: insertError } = await testUser.supabase
      .from('watched_episodes')
      .insert({ episode_id: episodes![0].id, watched_at: twoMonthsAgo.toISOString() })
    if (insertError) throw new Error(`Failed to insert backdated watched episode: ${insertError.message}`)
    await toggleEpisodeWatched(testUser.supabase, episodes![1].id, true)

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.monthlyActivity).toHaveLength(12)
    const byMonth = new Map(stats.monthlyActivity.map((entry) => [entry.month, entry.count]))
    expect(byMonth.get(monthKey(twoMonthsAgo))).toBe(1)
    expect(byMonth.get(oneMonthAgoKey)).toBe(0)
    expect(byMonth.get(monthKey(now))).toBe(1)
    const months = stats.monthlyActivity.map((entry) => entry.month)
    expect(months).toEqual([...months].sort())
  })

  it("puts a watch in the user's month, not the UTC one", async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const show = await addShow(
      testUser.supabase,
      showWithEpisodes(921, [], [
        {
          tmdbEpisodeId: 1,
          seasonNumber: 1,
          episodeNumber: 1,
          name: 'Boundary',
          overview: null,
          airDate: '2020-01-01',
          stillPath: null,
          runtime: 30,
        },
      ]),
    )
    const { data: episodes } = await testUser.supabase
      .from('episodes')
      .select('id')
      .eq('show_id', show.id)

    // 00:30 on the 1st of last month in Tokyo (UTC+9, no daylight saving)
    // is still the month before in UTC.
    const now = new Date()
    const tokyoMonthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 30)
    const watchedAt = new Date(tokyoMonthStart - 9 * 60 * 60 * 1000)
    const { error: insertError } = await testUser.supabase
      .from('watched_episodes')
      .insert({ episode_id: episodes![0].id, watched_at: watchedAt.toISOString() })
    if (insertError) throw new Error(`Failed to insert watched episode: ${insertError.message}`)

    const tokyoMonth = monthKey(new Date(tokyoMonthStart))
    const utcMonth = monthKey(watchedAt)
    const inTokyo = await getLibraryStats(testUser.supabase, 'Asia/Tokyo')
    const inUtc = await getLibraryStats(testUser.supabase, 'UTC')

    const count = (stats: typeof inTokyo, month: string) =>
      stats.monthlyActivity.find((entry) => entry.month === month)?.count
    expect(count(inTokyo, tokyoMonth)).toBe(1)
    expect(count(inTokyo, utcMonth)).toBe(0)
    expect(count(inUtc, utcMonth)).toBe(1)
  })

  it('reports exact status breakdown counts', async () => {
    const testUser = await createTestUserClient()
    cleanup = testUser.cleanup

    const watching = await addShow(testUser.supabase, showWithEpisodes(930, [], []))
    const completed = await addShow(testUser.supabase, showWithEpisodes(931, [], []))
    const dropped = await addShow(testUser.supabase, showWithEpisodes(932, [], []))
    await addShow(testUser.supabase, showWithEpisodes(933, [], []))

    await setWatchStatus(testUser.supabase, watching.id, 'watching')
    await setWatchStatus(testUser.supabase, completed.id, 'completed')
    await setWatchStatus(testUser.supabase, dropped.id, 'dropped')

    const stats = await getLibraryStats(testUser.supabase)

    expect(stats.statusBreakdown).toEqual({
      watching: 1,
      plan_to_watch: 1,
      completed: 1,
      dropped: 1,
    })
  })
})
