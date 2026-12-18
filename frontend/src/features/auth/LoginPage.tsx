import { ArrowRight, FileText, Share2, Upload } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useFocusOnMount, usePageTitle } from '../../shared/lib/hooks'
import { Alert } from '../../shared/ui/Alert'
import { Avatar } from '../../shared/ui/Avatar'
import { Button } from '../../shared/ui/Button'
import { Logo } from '../../shared/ui/Logo'
import { TextField } from '../../shared/ui/TextField'
import { useAuth } from './authContext'

const DEMO_PASSWORD = 'demo1234'
const DEMO_USERS = [
  { email: 'alice@ajaia.test', name: 'Alice Khan', role: 'Owner of the welcome doc' },
  { email: 'bob@ajaia.test', name: 'Bob Martin', role: 'Can edit the welcome doc' },
  { email: 'carol@ajaia.test', name: 'Carol Diaz', role: 'Can view the welcome doc' },
]

const HIGHLIGHTS = [
  { icon: FileText, text: 'Rich-text editing with autosave' },
  { icon: Upload, text: 'Import .txt, .md and .docx files' },
  { icon: Share2, text: 'Share as viewer or editor' },
]

export default function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'register'>('signin')
  usePageTitle(mode === 'signin' ? 'Sign in' : 'Create account')
  const { signIn, register } = useAuth()
  const heading = useFocusOnMount<HTMLHeadingElement>()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  async function submit(loginEmail: string, loginPassword: string) {
    setBusy(loginEmail)
    setError('')
    try {
      await signIn(loginEmail, loginPassword)
    } catch (err) {
      setError((err as Error).message)
      setBusy(null)
    }
  }

  async function createAccount() {
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    setBusy(email.trim())
    setError('')
    try {
      await register(name.trim(), email.trim(), password)
    } catch (err) {
      setError((err as Error).message)
      setBusy(null)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (mode === 'register') void createAccount()
    else void submit(email.trim(), password)
  }

  function switchMode() {
    setMode((m) => (m === 'signin' ? 'register' : 'signin'))
    setError('')
    heading.current?.focus()
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="bg-ink text-on-ink relative hidden flex-col justify-between overflow-hidden p-12 lg:flex">
        <div className="[&_.fill-ink]:fill-on-ink [&_.fill-on-ink]:fill-ink [&_.stroke-ink]:stroke-on-ink">
          <Logo />
        </div>
        <div className="max-w-md">
          <p className="font-mono text-xs tracking-[0.2em] uppercase opacity-60">Team documents</p>
          <h2 className="font-display mt-4 text-4xl leading-tight font-semibold">
            Write together.
            <br />
            <span className="font-serif font-normal italic opacity-80">Share with confidence.</span>
          </h2>
          <ul className="mt-10 space-y-4">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm opacity-85">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10">
                  <Icon size={17} aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs opacity-80">A take-home build for Ajaia.</p>
      </aside>

      <main id="main" className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="lg:hidden">
            <Logo />
          </div>
          <h1 ref={heading} tabIndex={-1} className="font-display mt-8 text-2xl font-semibold outline-none lg:mt-0">
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </h1>
          <p className="text-muted mt-1 text-sm">
            {mode === 'signin'
              ? 'Welcome back. Pick up where your team left off.'
              : 'Your own account: change your password and settings, and be shared with.'}
          </p>

          <form onSubmit={onSubmit} className="mt-7 space-y-4" noValidate={false}>
            {mode === 'register' && (
              <TextField
                label="Full name"
                autoComplete="name"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            )}
            <TextField
              label="Email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              label="Password"
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              hint={mode === 'register' ? 'At least 8 characters.' : undefined}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && (
              <Alert tone="error" onDismiss={() => setError('')}>
                {error}
              </Alert>
            )}
            <Button type="submit" variant="primary" className="w-full" loading={busy === email.trim()}>
              {mode === 'signin' ? 'Sign in' : 'Create account'}
            </Button>
          </form>
          <p className="text-muted mt-4 text-center text-sm">
            {mode === 'signin' ? 'New here? ' : 'Already have an account? '}
            <button type="button" onClick={switchMode} className="text-accent font-medium hover:underline">
              {mode === 'signin' ? 'Create an account' : 'Sign in instead'}
            </button>
          </p>

          <section aria-labelledby="demo-heading" className="border-line mt-10 border-t pt-6">
            <h2 id="demo-heading" className="text-sm font-semibold">
              Demo accounts
            </h2>
            <p className="text-faint mt-1 text-xs">
              Password <code className="bg-raised text-muted rounded px-1 py-0.5 font-mono">{DEMO_PASSWORD}</code>. Sign
              in as different people to try sharing.
            </p>
            <ul className="mt-3 space-y-2">
              {DEMO_USERS.map((u) => (
                <li key={u.email}>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void submit(u.email, DEMO_PASSWORD)}
                    className="group border-line bg-surface hover:border-line-strong flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:opacity-60"
                  >
                    <Avatar name={u.name} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{u.name}</span>
                      <span className="text-faint block truncate text-xs">{u.role}</span>
                    </span>
                    <ArrowRight
                      size={16}
                      aria-hidden
                      className="text-faint transition-transform group-hover:translate-x-0.5"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </div>
  )
}
