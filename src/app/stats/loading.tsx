export default function StatsLoading() {
  return (
    <main className="page flex flex-col gap-8" aria-busy="true">
      <div className="skeleton h-11 w-28 rounded" />

      <section className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-2 rounded-2xl bg-surface-strong p-4">
            <div className="skeleton h-6 w-10 rounded" />
            <div className="skeleton h-2.5 w-14 rounded" />
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <div className="skeleton h-3 w-20 rounded" />
        <div className="skeleton h-2 w-full rounded-full" />
        <div className="flex gap-4">
          <div className="skeleton h-2.5 w-16 rounded" />
          <div className="skeleton h-2.5 w-16 rounded" />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="skeleton h-3 w-24 rounded" />
        <div className="flex flex-col gap-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex flex-col gap-1">
              <div className="skeleton h-3 w-1/3 rounded" />
              <div className="skeleton h-1.5 w-full rounded-full" />
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
