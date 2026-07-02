# Phase 1 — Foundation & Auth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up Supabase auth so the app is a single-user, login-protected shell — unauthenticated visitors are redirected to `/login`, and a signed-in user sees a minimal authenticated home with sign-out.

**Architecture:** `@supabase/ssr` provides three touch points: a browser client (client components), a server client (server components / actions, reads cookies via async `cookies()`), and a `proxy.ts` at `src/` that refreshes the session on every request and redirects unauthenticated users. All auth decisions route through one pure helper, `isPublicPath`, which is the only unit-tested piece; the rest is wiring verified by running the app against a real Supabase project.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind v4, TypeScript, `@supabase/ssr` + `@supabase/supabase-js`, Vitest (test runner), pnpm.

## Global Constraints

- **Next.js is a modified build with breaking changes.** Verify APIs against `node_modules/next/dist/docs/` and via the `context7` MCP server. Confirmed for this phase: the middleware convention is **renamed to `proxy`** — use `src/proxy.ts` exporting a `proxy` function, not `middleware.ts`.
- **Package manager is pnpm.** Use `pnpm` for every install/script (`pnpm add`, `pnpm test`, `pnpm build`).
- **Path alias:** `@/*` → `./src/*` (from `tsconfig.json`).
- **Git identity for all commits in this repo:** name `brunoteo`, email `brunoteo@hotmail.it`. Already configured locally; do not change it.
- **TMDB / secrets never reach the browser.** Only `NEXT_PUBLIC_*` vars are client-safe. (No TMDB in this phase, but the rule stands.)
- **Single-user model:** there is NO public sign-up. The one account is created manually in the Supabase dashboard. The login page only signs in.

---

## Prerequisites (human, before Task 1)

1. Create a Supabase project at https://supabase.com. From **Project Settings → API**, copy the **Project URL** and the **publishable key** (`sb_publishable_...`; older projects call this the `anon` key).
2. In **Authentication → Providers → Email**, ensure "Email" is enabled. For a single-user app you can turn **"Confirm email" off** to skip the confirmation step.
3. In **Authentication → Users → Add user → Create new user**, create your account (email + password) and tick **"Auto Confirm User"** so it's immediately usable.

These values go into `.env.local` in Task 1. The app cannot log in until they're present.

---

## File structure for this phase

- Create `.env.example` — documents required env vars (committed).
- Create `.env.local` — real values (gitignored; created by human, not committed).
- Modify `.gitignore` — allow `.env.example` through the `.env*` ignore.
- Modify `package.json` — add deps + test scripts (via pnpm).
- Create `vitest.config.ts` — test runner config.
- Create `src/lib/auth/paths.ts` — `isPublicPath(pathname)` pure helper.
- Create `src/lib/auth/paths.test.ts` — its unit tests.
- Create `src/lib/supabase/client.ts` — browser client factory.
- Create `src/lib/supabase/server.ts` — server client factory (async).
- Create `src/proxy.ts` — session refresh + auth redirect.
- Create `src/app/login/actions.ts` — `login` + `signOut` server actions.
- Create `src/app/login/page.tsx` — login form.
- Modify `src/app/page.tsx` — minimal authenticated home + sign-out.

---

## Task 1: Project setup — dependencies, env, test runner

**Files:**
- Modify: `package.json` (scripts + deps, via pnpm)
- Create: `.env.example`
- Create: `.env.local` (human fills real values; gitignored)
- Modify: `.gitignore`
- Create: `vitest.config.ts`
- Create: `src/lib/sanity.test.ts` (temporary, deleted at end of task)

**Interfaces:**
- Consumes: nothing (first task).
- Produces: a working `pnpm test` command (Vitest) and installed `@supabase/ssr` / `@supabase/supabase-js`; env vars `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` available at runtime.

- [ ] **Step 1: Install runtime and dev dependencies**

```bash
pnpm add @supabase/ssr @supabase/supabase-js
pnpm add -D vitest
```

- [ ] **Step 2: Add test scripts to `package.json`**

Edit the `"scripts"` block so it reads:

```json
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint",
    "test": "vitest run",
    "test:watch": "vitest"
  },
```

- [ ] **Step 3: Create `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
})
```

- [ ] **Step 4: Create `.env.example`**

```bash
# Supabase — from Project Settings → API
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxx
```

- [ ] **Step 5: Allow `.env.example` past `.gitignore`**

The current `.gitignore` ignores `.env*`. Add an exception immediately after that line so the example is committable. Find:

```
# env files (can opt-in for committing if needed)
.env*
```

and change it to:

```
# env files (can opt-in for committing if needed)
.env*
!.env.example
```

- [ ] **Step 6: Create `.env.local` with real values** (human step)

Create `.env.local` (NOT committed — it stays ignored) using the values from the Prerequisites section:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<your-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<your-key>
```

- [ ] **Step 7: Add a temporary sanity test to prove Vitest runs**

Create `src/lib/sanity.test.ts`:

```ts
import { describe, it, expect } from 'vitest'

describe('sanity', () => {
  it('runs the test runner', () => {
    expect(1 + 1).toBe(2)
  })
})
```

- [ ] **Step 8: Run the sanity test — verify it passes**

Run: `pnpm test`
Expected: Vitest reports 1 passed test (`src/lib/sanity.test.ts`).

- [ ] **Step 9: Delete the sanity test**

```bash
rm src/lib/sanity.test.ts
```

- [ ] **Step 10: Verify the app still builds**

Run: `pnpm build`
Expected: build completes with no errors.

- [ ] **Step 11: Commit**

```bash
git add package.json pnpm-lock.yaml vitest.config.ts .env.example .gitignore
git commit -m "chore: add supabase deps, env scaffolding, and vitest"
```

---

## Task 2: `isPublicPath` auth helper (TDD)

This is the one piece of real logic in the phase: deciding which paths skip the auth redirect. It's pure and fully unit-tested.

**Files:**
- Create: `src/lib/auth/paths.ts`
- Test: `src/lib/auth/paths.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `export function isPublicPath(pathname: string): boolean` — returns `true` for `/login` and `/auth` and any path nested under them; `false` for everything else. Consumed by `src/proxy.ts` in Task 4.

- [ ] **Step 1: Write the failing test**

Create `src/lib/auth/paths.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { isPublicPath } from '@/lib/auth/paths'

describe('isPublicPath', () => {
  it('treats the login page as public', () => {
    expect(isPublicPath('/login')).toBe(true)
  })

  it('treats paths nested under a public prefix as public', () => {
    expect(isPublicPath('/login/reset')).toBe(true)
    expect(isPublicPath('/auth/callback')).toBe(true)
  })

  it('treats the app root and library as protected', () => {
    expect(isPublicPath('/')).toBe(false)
    expect(isPublicPath('/library')).toBe(false)
    expect(isPublicPath('/show/1399')).toBe(false)
  })

  it('does not treat a lookalike prefix as public', () => {
    expect(isPublicPath('/loginsomething')).toBe(false)
    expect(isPublicPath('/authorize')).toBe(false)
  })
})
```

- [ ] **Step 2: Run the test — verify it fails**

Run: `pnpm test src/lib/auth/paths.test.ts`
Expected: FAIL — cannot resolve `@/lib/auth/paths` / `isPublicPath is not a function`.

- [ ] **Step 3: Write the minimal implementation**

Create `src/lib/auth/paths.ts`:

```ts
/** Route prefixes reachable without an authenticated session. */
const PUBLIC_PREFIXES = ['/login', '/auth']

/**
 * True when `pathname` is a public route (exact match or nested under a public
 * prefix). Used by the proxy to decide whether to redirect to /login.
 */
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
  )
}
```

- [ ] **Step 4: Run the test — verify it passes**

Run: `pnpm test src/lib/auth/paths.test.ts`
Expected: PASS — 4 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/lib/auth/paths.ts src/lib/auth/paths.test.ts
git commit -m "feat: add isPublicPath auth route helper"
```

---

## Task 3: Supabase client factories

**Files:**
- Create: `src/lib/supabase/client.ts`
- Create: `src/lib/supabase/server.ts`

**Interfaces:**
- Consumes: env vars `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Produces:
  - `src/lib/supabase/client.ts`: `export function createClient()` — browser client (sync).
  - `src/lib/supabase/server.ts`: `export async function createClient()` — server client (async; awaits `cookies()`). Consumed by proxy, server actions, and server components.

> No unit tests here: these are thin factories over `@supabase/ssr` that require a live project and real cookies to exercise. They're verified end-to-end in Task 5.

- [ ] **Step 1: Create the browser client**

Create `src/lib/supabase/client.ts`:

```ts
import { createBrowserClient } from '@supabase/ssr'

/** Supabase client for use in Client Components. */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  )
}
```

- [ ] **Step 2: Create the server client**

Create `src/lib/supabase/server.ts`:

```ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

/**
 * Supabase client for Server Components, Server Actions, and the proxy.
 * `cookies()` is async in this Next.js build, so this factory is async too.
 */
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            )
          } catch {
            // Called from a Server Component where cookies are read-only.
            // Safe to ignore — the proxy refreshes the session cookie.
          }
        },
      },
    },
  )
}
```

- [ ] **Step 3: Verify the project type-checks and builds**

Run: `pnpm build`
Expected: build completes with no type errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/supabase/client.ts src/lib/supabase/server.ts
git commit -m "feat: add supabase browser and server client factories"
```

---

## Task 4: Auth proxy (session refresh + redirect)

**Files:**
- Create: `src/proxy.ts`

**Interfaces:**
- Consumes: `isPublicPath` from `@/lib/auth/paths` (Task 2); env vars.
- Produces: a `proxy(request)` export that refreshes the Supabase session on every matched request and redirects unauthenticated users to `/login`. This is the file-convention entry point — no other code imports it.

> Note: this file builds its own `createServerClient` inline (not `@/lib/supabase/server`) because it manages cookies against the `NextResponse`, not `next/headers`. This is the documented Supabase proxy pattern.

- [ ] **Step 1: Create `src/proxy.ts`**

```ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { isPublicPath } from '@/lib/auth/paths'

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  // Do not run code between createServerClient and getUser(): it keeps the
  // session cookie in sync and avoids random logouts. Do not remove getUser().
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user && !isPublicPath(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  // Must return supabaseResponse unchanged so refreshed cookies reach the browser.
  return supabaseResponse
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon)
     * - image assets
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
```

- [ ] **Step 2: Verify build**

Run: `pnpm build`
Expected: build completes; no complaint about the `proxy` file convention.

- [ ] **Step 3: Commit**

```bash
git add src/proxy.ts
git commit -m "feat: add supabase auth proxy with login redirect"
```

---

## Task 5: Login page, auth actions, and protected home

Completes the loop: a login form, `login`/`signOut` server actions, and a minimal authenticated home. Ends with a full manual verification against the live Supabase project (there is no automated substitute for real auth cookies).

**Files:**
- Create: `src/app/login/actions.ts`
- Create: `src/app/login/page.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `createClient` from `@/lib/supabase/server` (Task 3).
- Produces:
  - `login(formData: FormData): Promise<void>` and `signOut(): Promise<void>` server actions in `src/app/login/actions.ts`.
  - `/login` page and a protected `/` home.

- [ ] **Step 1: Create the auth server actions**

Create `src/app/login/actions.ts`:

```ts
'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function login(formData: FormData): Promise<void> {
  const email = String(formData.get('email') ?? '')
  const password = String(formData.get('password') ?? '')

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`)
  }

  redirect('/')
}

export async function signOut(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
```

- [ ] **Step 2: Create the login page**

Create `src/app/login/page.tsx`:

```tsx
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
```

- [ ] **Step 3: Replace the default home with a protected shell**

Replace the entire contents of `src/app/page.tsx` with:

```tsx
import { createClient } from '@/lib/supabase/server'
import { signOut } from './login/actions'

export default async function Home() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-neutral-950 p-6 text-neutral-100">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">TV Series Tracker</h1>
        <p className="mt-2 text-neutral-400">
          Signed in as {user?.email ?? 'unknown'}
        </p>
      </div>

      <form action={signOut}>
        <button
          type="submit"
          className="rounded-md border border-neutral-700 px-4 py-2 text-sm hover:bg-neutral-800"
        >
          Sign out
        </button>
      </form>
    </main>
  )
}
```

- [ ] **Step 4: Verify the build passes**

Run: `pnpm build`
Expected: build completes with no errors.

- [ ] **Step 5: Manual verification — the full auth loop**

Confirm `.env.local` has real values and a confirmed user exists (Prerequisites). Then:

Run: `pnpm dev`

Verify each, in order:
1. Visit `http://localhost:3000/` while signed out → you are redirected to `/login`.
2. Visit `http://localhost:3000/library` (a non-existent but protected path) → redirected to `/login` (proves the proxy protects arbitrary routes, not just `/`).
3. Submit the login form with a **wrong** password → you stay on `/login` and see the error message.
4. Submit with the **correct** credentials → you land on `/` and see "Signed in as <your email>".
5. Reload `/` → you stay signed in (session cookie persisted; no redirect).
6. Click **Sign out** → you return to `/login`, and visiting `/` again redirects to `/login`.

Expected: all six behave as described. If step 1/2 don't redirect, the `proxy.ts` matcher or env vars are wrong; if step 4 loops back to login, check the publishable key and that the user is confirmed.

- [ ] **Step 6: Commit**

```bash
git add src/app/login/actions.ts src/app/login/page.tsx src/app/page.tsx
git commit -m "feat: add login page, auth actions, and protected home"
```

---

## Phase 1 Definition of Done

- `pnpm test` passes (the `isPublicPath` suite).
- `pnpm build` succeeds.
- Manual auth loop (Task 5, Step 5) verified end to end against the live Supabase project.
- All work committed as `brunoteo`.

## Self-review notes (author)

- **Spec coverage:** Covers the spec's "Auth via Supabase middleware; login page is the only public route." Data model, TMDB, and feature pages are intentionally out of scope — they are Phases 2–5 per the roadmap.
- **Placeholders:** none — every step has concrete code or an exact command.
- **Type consistency:** `createClient` (server, async) is the name produced in Task 3 and consumed in Tasks 4/5; `isPublicPath` signature is identical across Tasks 2 and 4; server actions `login`/`signOut` signatures match between `actions.ts` and their consumers.
