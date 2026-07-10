export default function LibraryLoading() {
  return (
    <main className="flex flex-col gap-5 px-6 pt-4">
      <div className="flex flex-col gap-1.5">
        <div className="skeleton h-7 w-28 rounded" />
        <div className="skeleton h-3 w-16 rounded" />
      </div>

      <div className="-mx-6 flex gap-2.5 overflow-x-auto px-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="skeleton h-9 w-20 shrink-0 rounded-full" />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="skeleton aspect-[2/3] rounded-2xl" />
            <div className="skeleton h-3.5 w-3/4 rounded" />
            <div className="skeleton h-2.5 w-1/2 rounded" />
          </div>
        ))}
      </div>
    </main>
  )
}
