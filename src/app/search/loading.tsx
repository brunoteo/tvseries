export default function SearchLoading() {
  return (
    <main className="page flex flex-col gap-5" aria-busy="true">
      <h1 className="font-serif text-4xl">Search</h1>
      <div className="skeleton h-13 rounded-2xl" />
    </main>
  )
}
