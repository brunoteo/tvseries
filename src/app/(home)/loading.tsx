export default function HomeLoading() {
  return (
    <main className="page flex flex-col gap-8" aria-busy="true">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-4xl">Up next</h1>
        <div className="skeleton size-11 rounded-full" />
      </div>
      <div className="flex flex-col gap-4">
        <div className="skeleton aspect-[4/5] max-h-[26rem] w-full rounded-3xl" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3.5 py-2">
            <div className="skeleton h-[72px] w-12 rounded-lg" />
            <div className="flex flex-1 flex-col gap-2">
              <div className="skeleton h-4 w-2/3 rounded" />
              <div className="skeleton h-3 w-1/3 rounded" />
            </div>
            <div className="skeleton size-11 rounded-full" />
          </div>
        ))}
      </div>
    </main>
  )
}
