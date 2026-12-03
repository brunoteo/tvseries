'use client'

import { useActionState, useState } from 'react'
import { login, type LoginState } from './actions'

const INITIAL: LoginState = { email: '', error: null }
const FIELD =
  'min-h-13 w-full rounded-2xl border border-border bg-surface-strong px-4 text-base text-primary'

export function LoginForm() {
  const [state, action, isPending] = useActionState(login, INITIAL)
  const [showPassword, setShowPassword] = useState(false)

  return (
    <form action={action} className="flex flex-col gap-5">
      {state.error ? (
        <p id="login-error" role="alert" className="text-base text-danger">
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <label htmlFor="email" className="text-sm text-secondary">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="username"
          spellCheck={false}
          enterKeyHint="next"
          defaultValue={state.email}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? 'login-error' : undefined}
          className={FIELD}
        />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="current-password" className="text-sm text-secondary">
          Password
        </label>
        <div className="relative">
          <input
            id="current-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="current-password"
            enterKeyHint="done"
            aria-invalid={state.error ? true : undefined}
            aria-describedby={state.error ? 'login-error' : undefined}
            className={`${FIELD} pr-20`}
          />
          <button
            type="button"
            aria-pressed={showPassword}
            aria-label="Show password"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute inset-y-0 right-1 min-w-16 text-sm text-gold"
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="pressable min-h-13 rounded-2xl bg-gold text-base font-semibold text-ink disabled:opacity-60"
      >
        {isPending ? 'Signing in' : 'Sign in'}
      </button>
    </form>
  )
}
