import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  getSeasonDetails,
  getShowDetails,
  getTrendingShows,
  isTmdbNotFound,
  searchShows,
} from './client'

const okResponse = (body: unknown) =>
  ({ ok: true, status: 200, statusText: 'OK', json: async () => body }) as Response

const errorResponse = (status: number, statusText: string) =>
  ({ ok: false, status, statusText, json: async () => ({}) }) as Response

describe('tmdb client', () => {
  beforeEach(() => {
    vi.stubEnv('TMDB_API_KEY', 'test-key')
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  describe('searchShows', () => {
    it('maps TMDB search results to the domain shape', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({
          page: 1,
          total_pages: 1,
          total_results: 1,
          results: [
            {
              id: 1399,
              name: 'Show Name',
              overview: 'A show.',
              poster_path: '/poster.jpg',
              first_air_date: '2011-04-17',
            },
          ],
        }),
      )

      const results = await searchShows('show name')

      expect(results).toEqual([
        {
          id: 1399,
          name: 'Show Name',
          overview: 'A show.',
          posterPath: '/poster.jpg',
          firstAirDate: '2011-04-17',
        },
      ])
    })

    it('sends the query and api key as query params', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({ page: 1, total_pages: 0, total_results: 0, results: [] }),
      )

      await searchShows('dune')

      const requestedUrl = vi.mocked(fetch).mock.calls[0][0] as URL
      expect(requestedUrl.toString()).toContain('/search/tv')
      expect(requestedUrl.searchParams.get('query')).toBe('dune')
      expect(requestedUrl.searchParams.get('api_key')).toBe('test-key')
    })

    it('throws when TMDB_API_KEY is not set', async () => {
      vi.stubEnv('TMDB_API_KEY', '')

      await expect(searchShows('dune')).rejects.toThrow(
        'Missing required env var: TMDB_API_KEY',
      )
    })

    it('throws when TMDB responds with an error status', async () => {
      vi.mocked(fetch).mockResolvedValue(errorResponse(404, 'Not Found'))

      await expect(searchShows('dune')).rejects.toThrow(/404/)
    })

    it('normalizes an empty first_air_date to null', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({
          page: 1,
          total_pages: 1,
          total_results: 1,
          results: [
            {
              id: 1399,
              name: 'Show Name',
              overview: 'A show.',
              poster_path: '/poster.jpg',
              first_air_date: '',
            },
          ],
        }),
      )

      const results = await searchShows('show name')

      expect(results[0].firstAirDate).toBeNull()
    })
  })

  describe('getShowDetails', () => {
    it('maps show details, including genre names and season summaries', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({
          id: 1399,
          name: 'Show Name',
          overview: 'A show.',
          poster_path: '/poster.jpg',
          backdrop_path: '/backdrop.jpg',
          status: 'Ended',
          first_air_date: '2011-04-17',
          genres: [
            { id: 10765, name: 'Sci-Fi & Fantasy' },
            { id: 18, name: 'Drama' },
          ],
          seasons: [
            { season_number: 0, episode_count: 2 },
            { season_number: 1, episode_count: 10 },
          ],
          vote_average: 8.4,
          vote_count: 21000,
        }),
      )

      const show = await getShowDetails(1399)

      expect(show).toEqual({
        id: 1399,
        name: 'Show Name',
        overview: 'A show.',
        posterPath: '/poster.jpg',
        backdropPath: '/backdrop.jpg',
        status: 'Ended',
        firstAirDate: '2011-04-17',
        genres: ['Sci-Fi & Fantasy', 'Drama'],
        seasons: [
          { seasonNumber: 0, episodeCount: 2 },
          { seasonNumber: 1, episodeCount: 10 },
        ],
        voteAverage: 8.4,
        voteCount: 21000,
      })
    })

    it('normalizes an empty first_air_date to null', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({
          id: 1399,
          name: 'Show Name',
          overview: 'A show.',
          poster_path: '/poster.jpg',
          backdrop_path: '/backdrop.jpg',
          status: 'Returning Series',
          first_air_date: '',
          genres: [],
          seasons: [],
        }),
      )

      const show = await getShowDetails(1399)

      expect(show.firstAirDate).toBeNull()
    })
  })

  describe('getSeasonDetails', () => {
    it('maps season episodes to the domain shape', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({
          season_number: 1,
          episodes: [
            {
              id: 63056,
              season_number: 1,
              episode_number: 1,
              name: 'Winter Is Coming',
              overview: 'The first episode.',
              air_date: '2011-04-17',
              still_path: '/still.jpg',
              runtime: 62,
              vote_average: 8.1,
              vote_count: 320,
            },
          ],
        }),
      )

      const season = await getSeasonDetails(1399, 1)

      expect(season).toEqual({
        seasonNumber: 1,
        episodes: [
          {
            id: 63056,
            seasonNumber: 1,
            episodeNumber: 1,
            name: 'Winter Is Coming',
            overview: 'The first episode.',
            airDate: '2011-04-17',
            stillPath: '/still.jpg',
            runtime: 62,
            voteAverage: 8.1,
            voteCount: 320,
          },
        ],
      })
    })

    it('normalizes an empty air_date to null', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({
          season_number: 1,
          episodes: [
            {
              id: 63057,
              season_number: 1,
              episode_number: 2,
              name: 'Unaired Episode',
              overview: 'Coming soon.',
              air_date: '',
              still_path: null,
              runtime: null,
            },
          ],
        }),
      )

      const season = await getSeasonDetails(1399, 1)

      expect(season.episodes[0].airDate).toBeNull()
    })
  })

  describe('getTrendingShows', () => {
    it('maps the weekly trending list', async () => {
      vi.mocked(fetch).mockResolvedValue(
        okResponse({
          results: [
            { id: 1, name: 'Hot Show', overview: '', poster_path: null, first_air_date: '' },
          ],
        }),
      )

      const results = await getTrendingShows()

      const requestedUrl = vi.mocked(fetch).mock.calls[0][0] as URL
      expect(requestedUrl.pathname).toBe('/3/trending/tv/week')
      expect(results).toEqual([
        { id: 1, name: 'Hot Show', overview: '', posterPath: null, firstAirDate: null },
      ])
    })
  })

  describe('isTmdbNotFound', () => {
    it('recognises a 404 and nothing else', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(errorResponse(404, 'Not Found'))
      const notFound = await getShowDetails(1).catch((error: unknown) => error)
      vi.mocked(fetch).mockResolvedValueOnce(errorResponse(500, 'Server Error'))
      const serverError = await getShowDetails(1).catch((error: unknown) => error)

      expect(isTmdbNotFound(notFound)).toBe(true)
      expect(isTmdbNotFound(serverError)).toBe(false)
      expect(isTmdbNotFound(new Error('other'))).toBe(false)
    })
  })
})

describe('TMDB ids', () => {
  it.each([0, -1, 1.5, NaN, '1/../../account'])('rejects %s before any request', async (id) => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(getShowDetails(id as number)).rejects.toThrow('Invalid TMDB id')
    await expect(getSeasonDetails(id as number, 1)).rejects.toThrow('Invalid TMDB id')
    await expect(getSeasonDetails(1, '../x' as unknown as number)).rejects.toThrow('Invalid TMDB id')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
