import { login } from './actions'

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-950 p-6 text-neutral-100">
      <form
        action={login}
        className="w-full max-w-sm space-y-4 rounded-xl border border-neutral-800 bg-neutral-900 p-8"
      >
        <h1 className="text-xl font-semibold">Sign in</h1>

        {error ? (
          <p className="rounded-md bg-red-950 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        ) : null}

        <label className="block space-y-1">
          <span className="text-sm text-neutral-400">Email</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 outline-none focus:border-neutral-500"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm text-neutral-400">Password</span>
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 outline-none focus:border-neutral-500"
          />
        </label>

        <button
          type="submit"
          className="w-full rounded-md bg-neutral-100 px-3 py-2 font-medium text-neutral-900 hover:bg-white"
        >
          Sign in
        </button>
      </form>
    </main>
  )
}
