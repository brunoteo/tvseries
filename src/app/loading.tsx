export default function HomeLoading() {
  return (
    <main className="flex flex-col gap-8 px-6 pt-4">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-2">
          <div className="skeleton h-3.5 w-28 rounded" />
          <div className="skeleton h-3 w-36 rounded" />
        </div>
        <div className="skeleton h-9 w-9 rounded-full" />
      </div>

      <section className="flex flex-col gap-3">
        <div className="skeleton h-3 w-36 rounded" />
        <div className="skeleton aspect-video w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-3">
          <div className="skeleton aspect-video rounded-2xl" />
          <div className="skeleton aspect-video rounded-2xl" />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="skeleton h-3 w-32 rounded" />
        <div className="flex flex-col gap-3.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3.5 py-1">
              <div className="skeleton h-11 w-11 shrink-0 rounded-[10px]" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="skeleton h-3 w-2/3 rounded" />
                <div className="skeleton h-2.5 w-1/3 rounded" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
