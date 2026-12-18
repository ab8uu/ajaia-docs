import { ArrowRight, FileText, Moon, Share2, Sun, Upload } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ACCENTS, useAccent, useFocusOnMount, usePageTitle, useTheme } from '../../shared/lib/hooks'
import { passwordProblem } from '../../shared/lib/password'
import { PasswordStrength } from '../../shared/ui/PasswordStrength'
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
    const problem = passwordProblem(password, name, email.trim())
    if (problem) {
      setError(problem)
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
      <aside className="auth-hero relative hidden flex-col justify-between overflow-hidden p-12 lg:flex">
        <span aria-hidden className="auth-orb h-72 w-72 bg-white/30" style={{ top: '30%', left: '55%' }} />
        <div className="relative [&_.fill-ink]:fill-white [&_.fill-on-ink]:fill-[#111827] [&_.stroke-ink]:stroke-white">
          <Logo />
        </div>
        <div className="relative max-w-md">
          <p className="font-mono text-xs tracking-[0.2em] text-white/70 uppercase">Team documents</p>
          <h2 className="font-display mt-4 text-4xl leading-tight font-semibold">
            Write together.
            <br />
            <span className="font-serif font-normal text-white/85 italic">Share with confidence.</span>
          </h2>
          <ul className="mt-8 space-y-3.5">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/90">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/12 ring-1 ring-white/15 backdrop-blur">
                  <Icon size={17} aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
          <div aria-hidden className="relative mt-12 h-44">
            <div
              className="auth-card-float absolute top-0 left-0 w-64 rounded-2xl bg-white/95 p-4 text-[#111827] shadow-2xl"
              style={{ ['--r' as string]: '-3deg' }}
            >
              <div className="flex items-center gap-2">
                <span className="h-6 w-6 rounded-md" style={{ background: 'var(--hero-a, #1f5fbf)' }} />
                <span className="text-xs font-semibold">Q1 product plan</span>
              </div>
              <div className="mt-3 space-y-1.5">
                <div className="h-2 w-11/12 rounded bg-black/10" />
                <div className="h-2 w-9/12 rounded bg-black/10" />
                <div className="flex items-center gap-1.5 pt-1">
                  <span className="h-3 w-3 rounded-[3px]" style={{ background: 'var(--hero-a, #1f5fbf)' }} />
                  <div className="h-2 w-7/12 rounded bg-black/10" />
                </div>
                <div className="h-2 w-5/12 rounded bg-yellow-300/80" />
              </div>
            </div>
            <div
              className="auth-card-float absolute top-10 left-52 w-52 rounded-2xl bg-white/90 p-3.5 text-[#111827] shadow-2xl"
              style={{ ['--r' as string]: '4deg', animationDelay: '-3s' }}
            >
              <p className="text-[11px] font-semibold">Shared with</p>
              <div className="mt-2 flex -space-x-2">
                {['#1f5fbf', '#a23a6b', '#b4371f'].map((c) => (
                  <span key={c} className="h-7 w-7 rounded-full ring-2 ring-white" style={{ background: c }} />
                ))}
              </div>
              <p className="mt-2 text-[11px] text-black/60">Edited just now by Bob</p>
            </div>
          </div>
        </div>
        <p className="relative text-xs text-white/75">A take-home build for Ajaia.</p>
      </aside>

      <main id="main" className="auth-side relative flex items-center justify-center p-6 sm:p-10">
        <ThemePicker />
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
              hint={mode === 'register' ? '12+ characters, or 8+ mixing letters, numbers and symbols.' : undefined}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {mode === 'register' && (
              <PasswordStrength id="password-strength" password={password} name={name} email={email.trim()} />
            )}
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

/** Theme controls on the sign-in page: light / dark and the colour theme. */
function ThemePicker() {
  const { theme, toggle } = useTheme()
  const { accent, setAccent } = useAccent()
  return (
    <div className="absolute top-4 right-4 flex items-center gap-2">
      <div
        role="radiogroup"
        aria-label="Colour theme"
        className="bg-surface border-line flex gap-1 rounded-full border p-1"
      >
        {ACCENTS.map((a) => (
          <button
            key={a.value}
            type="button"
            role="radio"
            aria-checked={accent === a.value}
            aria-label={a.label}
            title={a.label}
            onClick={() => setAccent(a.value)}
            className={`flex h-6 w-6 items-center justify-center rounded-full ${accent === a.value ? 'ring-ink ring-2' : ''}`}
          >
            <span className="h-4 w-4 rounded-full" style={{ background: a.swatch }} />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        className="bg-surface border-line text-muted hover:text-ink flex h-8 w-8 items-center justify-center rounded-full border"
      >
        {theme === 'dark' ? <Sun size={15} aria-hidden /> : <Moon size={15} aria-hidden />}
      </button>
    </div>
  )
}
