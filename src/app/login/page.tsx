import { LoginForm } from './login-form'

export default function LoginPage() {
  return (
    <main className="page flex min-h-dvh flex-col gap-8 pt-[calc(env(safe-area-inset-top)+12dvh)]">
      <h1 className="font-serif text-5xl leading-none">Pick up where you left off.</h1>
      <LoginForm />
    </main>
  )
}
