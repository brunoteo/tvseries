export default function CalendarLoading() {
  return (
    <main className="page flex flex-col gap-7" aria-busy="true">
      <h1 className="font-serif text-4xl">Calendar</h1>
      <div className="flex flex-col gap-4">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3.5">
            <div className="skeleton h-[66px] w-11 rounded-lg" />
            <div className="flex flex-1 flex-col gap-2">
              <div className="skeleton h-4 w-2/3 rounded" />
              <div className="skeleton h-3 w-1/2 rounded" />
            </div>
          </div>
        ))}
      </div>
    </main>
  )
}
