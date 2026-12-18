import { useState, type FormEvent } from 'react'
import { useAuth } from '../authContext'

const DEMO_USERS = [
  { email: 'alice@ajaia.test', name: 'Alice Khan', note: 'Owns the welcome document' },
  { email: 'bob@ajaia.test', name: 'Bob Martin', note: 'Editor on the welcome document' },
  { email: 'carol@ajaia.test', name: 'Carol Diaz', note: 'Viewer on the welcome document' },
]
const DEMO_PASSWORD = 'demo1234'

export default function Login() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(loginEmail: string, loginPassword: string) {
    setBusy(true)
    setError('')
    try {
      await signIn(loginEmail, loginPassword)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void submit(email, password)
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-100 p-6">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm ring-1 ring-stone-200">
        <h1 className="text-2xl font-semibold text-stone-900">Ajaia Docs</h1>
        <p className="mt-1 text-sm text-stone-500">Write, import and share documents with your team.</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-3">
          <label className="block text-sm font-medium text-stone-700">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
            />
          </label>
          <label className="block text-sm font-medium text-stone-700">
            Password
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
            />
          </label>
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-blue-600 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="mt-8 border-t border-stone-200 pt-6">
          <p className="text-sm font-medium text-stone-700">Demo accounts</p>
          <p className="text-xs text-stone-500">
            Password for all: <code className="rounded bg-stone-100 px-1">{DEMO_PASSWORD}</code>. Sign in as
            different people to test sharing.
          </p>
          <div className="mt-3 space-y-2">
            {DEMO_USERS.map((u) => (
              <button
                key={u.email}
                type="button"
                disabled={busy}
                onClick={() => void submit(u.email, DEMO_PASSWORD)}
                className="flex w-full items-center justify-between rounded-lg border border-stone-200 px-3 py-2 text-left hover:bg-stone-50 disabled:opacity-60"
              >
                <span>
                  <span className="block text-sm font-medium text-stone-800">{u.name}</span>
                  <span className="block text-xs text-stone-500">{u.email}</span>
                </span>
                <span className="text-xs text-stone-400">{u.note}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  )
}
