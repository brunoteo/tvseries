export default function LibraryLoading() {
  return (
    <main className="page flex flex-col gap-4" aria-busy="true">
      <h1 className="font-serif text-4xl">Library</h1>
      <div className="flex gap-2.5">
        <div className="skeleton h-12 flex-1 rounded-2xl" />
        <div className="skeleton h-12 w-32 rounded-2xl" />
      </div>
      <div className="-mx-5 flex gap-2 overflow-hidden px-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton h-11 w-24 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="skeleton aspect-[2/3] rounded-2xl" />
            <div className="skeleton h-4 w-3/4 rounded" />
            <div className="skeleton h-3 w-1/3 rounded" />
          </div>
        ))}
      </div>
    </main>
  )
}
