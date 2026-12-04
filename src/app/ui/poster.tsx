import Image from 'next/image'
import { tmdbImageUrl } from '@/lib/tmdb/image'

/** Decorative by default: the show's name is always next to it. */
export function Poster({
  path,
  sizes,
  className = '',
}: {
  path: string | null
  sizes: string
  className?: string
}) {
  const url = tmdbImageUrl(path)
  return (
    <div className={`poster-fallback relative aspect-[2/3] overflow-hidden ${className}`}>
      {url ? <Image src={url} alt="" fill sizes={sizes} className="object-cover" /> : null}
    </div>
  )
}
