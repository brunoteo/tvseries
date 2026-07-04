import { login } from './actions'

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams

  return (
    <main className="relative flex min-h-screen flex-col justify-end overflow-hidden px-7 pb-10">
      <div className="poster-fallback absolute inset-0 opacity-50" />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(25,22,16,.35) 0%, rgba(25,22,16,.75) 45%, #191610 100%)',
        }}
      />

      <div className="relative flex flex-col gap-8">
        <h1 className="font-serif text-4xl leading-[1.05] text-primary">
          Welcome back.
          <br />
          <span className="italic text-secondary">
            Pick up where you left off.
          </span>
        </h1>

        <form action={login} className="flex flex-col gap-4">
          {error ? (
            <p className="rounded-xl border border-red-900/50 bg-red-950/60 px-4 py-3 text-sm text-red-300">
              {error}
            </p>
          ) : null}

          <label className="block">
            <span className="mb-2 block text-xs tracking-wide text-muted">
              EMAIL
            </span>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              className="w-full rounded-2xl border border-border bg-surface-strong px-4 py-4 text-sm text-primary outline-none transition-colors focus:border-gold/60"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-xs tracking-wide text-muted">
              PASSWORD
            </span>
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="w-full rounded-2xl border border-border bg-surface-strong px-4 py-4 text-sm text-primary outline-none transition-colors focus:border-gold/60"
            />
          </label>

          <button
            type="submit"
            className="mt-1 rounded-2xl bg-gold px-4 py-4 text-sm font-semibold text-ink transition active:scale-[0.96] hover:brightness-110"
          >
            Sign in
          </button>
        </form>

        <p className="text-center text-sm text-muted">
          Your own library · <span className="text-gold">private account</span>
        </p>
      </div>
    </main>
  )
}
