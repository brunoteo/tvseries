import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="page flex flex-1 flex-col justify-center gap-4">
      <h1 className="font-serif text-4xl">Nothing here</h1>
      <p className="text-base text-secondary">This show or page doesn’t exist.</p>
      <Link
        href="/search"
        className="pressable flex min-h-13 items-center justify-center rounded-2xl bg-gold text-base font-semibold text-ink"
      >
        Find a show
      </Link>
    </main>
  )
}
