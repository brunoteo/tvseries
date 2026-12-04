export interface ShowPreview {
  tmdbId: number
  name: string
  posterPath: string | null
}

// Written only from click handlers, so it stays empty on the server.
const previews = new Map<number, ShowPreview>()

export function rememberShow(preview: ShowPreview): void {
  previews.set(preview.tmdbId, preview)
}

export function recallShow(tmdbId: number): ShowPreview | undefined {
  return previews.get(tmdbId)
}
