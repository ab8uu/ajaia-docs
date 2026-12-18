import { useEffect, useState, type FormEvent } from 'react'
import { api, type Share, type ShareRole, type User } from '../api'

export default function ShareDialog({ documentId, onClose }: { documentId: number; onClose: () => void }) {
  const [shares, setShares] = useState<Share[]>([])
  const [people, setPeople] = useState<User[]>([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<ShareRole>('viewer')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([api.listShares(documentId), api.users()])
      .then(([s, u]) => {
        setShares(s)
        setPeople(u)
      })
      .catch((err: Error) => setError(err.message))
  }, [documentId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function grant(targetEmail: string, targetRole: ShareRole) {
    setBusy(true)
    setError('')
    try {
      const share = await api.share(documentId, targetEmail, targetRole)
      setShares((current) => [...current.filter((s) => s.user.id !== share.user.id), share])
      setEmail('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function revoke(userId: number) {
    setError('')
    try {
      await api.unshare(documentId, userId)
      setShares((current) => current.filter((s) => s.user.id !== userId))
    } catch (err) {
      setError((err as Error).message)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void grant(email.trim(), role)
  }

  const sharedIds = new Set(shares.map((s) => s.user.id))
  const suggestions = people.filter((p) => !sharedIds.has(p.id))

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <h2 id="share-title" className="text-lg font-semibold text-stone-900">
            Share document
          </h2>
          <button onClick={onClose} aria-label="Close" className="rounded-md px-2 text-stone-500 hover:bg-stone-100">
            ✕
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-4 flex gap-2">
          <input
            type="email"
            required
            list="share-people"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
          <datalist id="share-people">
            {suggestions.map((p) => (
              <option key={p.id} value={p.email}>
                {p.name}
              </option>
            ))}
          </datalist>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as ShareRole)}
            className="rounded-lg border border-stone-300 px-2 text-sm"
            aria-label="Access level"
          >
            <option value="viewer">Can view</option>
            <option value="editor">Can edit</option>
          </select>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            Share
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <h3 className="mt-6 text-sm font-medium text-stone-700">People with access</h3>
        {shares.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">Only you can see this document.</p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-100">
            {shares.map((s) => (
              <li key={s.user.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-stone-800">{s.user.name}</p>
                  <p className="truncate text-xs text-stone-500">{s.user.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={s.role}
                    onChange={(e) => void grant(s.user.email, e.target.value as ShareRole)}
                    className="rounded-md border border-stone-200 px-1 py-0.5 text-xs"
                    aria-label={`Access for ${s.user.name}`}
                  >
                    <option value="viewer">Can view</option>
                    <option value="editor">Can edit</option>
                  </select>
                  <button onClick={() => void revoke(s.user.id)} className="text-xs text-red-600 hover:underline">
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
