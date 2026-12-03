import { AddShowButton } from './add-show-button'
import { Overview } from './overview'
import { ShowHeader } from './show-header'
import type { TmdbShowDetails } from '@/lib/tmdb/types'

function countLabel(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

/** A show that is not in the library yet. */
export function ShowPreviewScreen({ show }: { show: TmdbShowDetails }) {
  const seasons = show.seasons.filter((season) => season.seasonNumber > 0)
  const episodeCount = seasons.reduce((total, season) => total + season.episodeCount, 0)

  return (
    <main>
      <ShowHeader
        tmdbId={show.id}
        name={show.name}
        posterPath={show.posterPath}
        backdropPath={show.backdropPath}
        rating={show.voteCount ? show.voteAverage : null}
        year={show.firstAirDate?.slice(0, 4)}
        genres={show.genres}
      />
      <div className="flex flex-col gap-5 px-5 pt-5">
        <AddShowButton tmdbId={show.id} name={show.name} />
        {seasons.length > 0 ? (
          <p className="text-base text-secondary">
            {countLabel(seasons.length, 'season')}, {countLabel(episodeCount, 'episode')}
          </p>
        ) : null}
        {show.overview ? <Overview text={show.overview} /> : null}
      </div>
    </main>
  )
}
