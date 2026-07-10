import { describe, it, expect } from 'vitest'
import { buildNewShowInput } from './to-new-show-input'
import type { TmdbShowDetails, TmdbSeasonDetails } from './types'

const show: TmdbShowDetails = {
  id: 1399,
  name: 'Show Name',
  overview: 'A show.',
  posterPath: '/poster.jpg',
  backdropPath: '/backdrop.jpg',
  status: 'Ended',
  firstAirDate: '2011-04-17',
  genres: ['Drama'],
  seasons: [
    { seasonNumber: 0, episodeCount: 1 },
    { seasonNumber: 1, episodeCount: 2 },
  ],
  voteAverage: 8.4,
  voteCount: 21000,
}

const seasons: TmdbSeasonDetails[] = [
  {
    seasonNumber: 0,
    episodes: [
      {
        id: 900,
        seasonNumber: 0,
        episodeNumber: 1,
        name: 'Special',
        overview: null,
        airDate: '2011-04-01',
        stillPath: null,
        runtime: 10,
        voteAverage: 0,
        voteCount: 0,
      },
    ],
  },
  {
    seasonNumber: 1,
    episodes: [
      {
        id: 1,
        seasonNumber: 1,
        episodeNumber: 1,
        name: 'Episode One',
        overview: 'First.',
        airDate: '2011-04-17',
        stillPath: '/still1.jpg',
        runtime: 62,
        voteAverage: 8.1,
        voteCount: 320,
      },
      {
        id: 2,
        seasonNumber: 1,
        episodeNumber: 2,
        name: 'Episode Two',
        overview: 'Second.',
        airDate: '2011-04-24',
        stillPath: '/still2.jpg',
        runtime: 58,
        voteAverage: 7.9,
        voteCount: 280,
      },
    ],
  },
]

describe('buildNewShowInput', () => {
  it('maps show metadata straight through', () => {
    const input = buildNewShowInput(show, seasons)

    expect(input.tmdbId).toBe(1399)
    expect(input.name).toBe('Show Name')
    expect(input.overview).toBe('A show.')
    expect(input.posterPath).toBe('/poster.jpg')
    expect(input.backdropPath).toBe('/backdrop.jpg')
    expect(input.status).toBe('Ended')
    expect(input.firstAirDate).toBe('2011-04-17')
    expect(input.genres).toEqual(['Drama'])
    expect(input.voteAverage).toBe(8.4)
    expect(input.voteCount).toBe(21000)
  })

  it('flattens every season, including season 0, into one episode list', () => {
    const input = buildNewShowInput(show, seasons)

    expect(input.episodes).toHaveLength(3)
    expect(input.episodes.map((e) => [e.seasonNumber, e.episodeNumber])).toEqual([
      [0, 1],
      [1, 1],
      [1, 2],
    ])
  })

  it('maps episode fields with tmdbEpisodeId taken from the TMDB episode id', () => {
    const input = buildNewShowInput(show, seasons)

    expect(input.episodes[1]).toEqual({
      tmdbEpisodeId: 1,
      seasonNumber: 1,
      episodeNumber: 1,
      name: 'Episode One',
      overview: 'First.',
      airDate: '2011-04-17',
      stillPath: '/still1.jpg',
      runtime: 62,
      voteAverage: 8.1,
      voteCount: 320,
    })
  })
})
