import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link2, UserPlus } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { api, queryKeys, type Share, type ShareRole } from '../../shared/lib/api'
import { useAuth } from '../auth/authContext'
import { Alert } from '../../shared/ui/Alert'
import { Avatar } from '../../shared/ui/Avatar'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'
import { useToast } from '../../shared/ui/Toast'

const ROLE_LABEL: Record<ShareRole, string> = { viewer: 'Can view', editor: 'Can edit' }

function RoleSelect({ value, onChange, label }: { value: ShareRole; onChange: (role: ShareRole) => void; label: string }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as ShareRole)}
      aria-label={label}
      className="border-line bg-surface focus:border-line-strong h-9 rounded-lg border px-2 text-sm outline-none"
    >
      <option value="viewer">{ROLE_LABEL.viewer}</option>
      <option value="editor">{ROLE_LABEL.editor}</option>
    </select>
  )
}

interface ShareDialogProps {
  documentId: number
  documentTitle: string
  open: boolean
  onClose: () => void
}

export function ShareDialog({ documentId, documentTitle, open, onClose }: ShareDialogProps) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const toast = useToast()
  const emailId = useId()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<ShareRole>('viewer')
  const [error, setError] = useState('')

  const shares = useQuery({ queryKey: queryKeys.shares(documentId), queryFn: () => api.listShares(documentId), enabled: open })
  const people = useQuery({ queryKey: queryKeys.users, queryFn: api.users, enabled: open })

  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.shares(documentId) })
  const grant = useMutation({
    mutationFn: ({ to, as }: { to: string; as: ShareRole }) => api.share(documentId, to, as),
    onSuccess: (share: Share, { as }) => {
      setError('')
      setEmail('')
      toast(`${share.user.name} ${as === 'editor' ? 'can edit' : 'can view'} this document`)
      void refresh()
    },
    onError: (err: Error) => setError(err.message),
  })
  const revoke = useMutation({
    mutationFn: (share: Share) => api.unshare(documentId, share.user.id),
    onSuccess: (_, share) => {
      toast(`Removed ${share.user.name}`)
      void refresh()
    },
    onError: (err: Error) => setError(err.message),
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (email.trim()) grant.mutate({ to: email.trim(), as: role })
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/documents/${documentId}`)
      toast('Link copied. Only people with access can open it.')
    } catch {
      setError('Could not copy the link. Copy it from the address bar instead.')
    }
  }

  const sharedIds = new Set(shares.data?.map((s) => s.user.id))
  const suggestions = (people.data ?? []).filter((p) => !sharedIds.has(p.id))

  return (
    <Dialog open={open} onClose={onClose} title={`Share "${documentTitle}"`} description="People you add can find it under Shared with me.">
      <form onSubmit={onSubmit} className="flex flex-wrap gap-2">
        <label htmlFor={emailId} className="sr-only">
          Email address
        </label>
        <input
          id={emailId}
          type="email"
          required
          list="share-people"
          autoComplete="off"
          placeholder="Add people by email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="border-line bg-surface placeholder:text-faint focus:border-line-strong focus:ring-accent/15 h-9 min-w-0 flex-1 rounded-lg border px-3 text-sm outline-none focus:ring-4"
        />
        <datalist id="share-people">
          {suggestions.map((p) => (
            <option key={p.id} value={p.email}>
              {p.name}
            </option>
          ))}
        </datalist>
        <RoleSelect value={role} onChange={setRole} label="Access for new people" />
        <Button type="submit" variant="primary" size="sm" className="h-9" icon={<UserPlus size={15} aria-hidden />} loading={grant.isPending}>
          Share
        </Button>
      </form>

      {error && (
        <Alert tone="error" onDismiss={() => setError('')} className="mt-3">
          {error}
        </Alert>
      )}

      <h3 className="mt-6 text-sm font-semibold">People with access</h3>
      <ul className="mt-2 divide-line divide-y">
        {user && (
          <li className="flex items-center gap-3 py-2.5">
            <Avatar name={user.name} size={32} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{user.name} (you)</span>
              <span className="text-faint block truncate text-xs">{user.email}</span>
            </span>
            <span className="text-faint text-sm">Owner</span>
          </li>
        )}
        {shares.data?.map((share) => (
          <li key={share.user.id} className="flex items-center gap-3 py-2.5">
            <Avatar name={share.user.name} size={32} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{share.user.name}</span>
              <span className="text-faint block truncate text-xs">{share.user.email}</span>
            </span>
            <RoleSelect
              value={share.role}
              label={`Access for ${share.user.name}`}
              onChange={(next) => grant.mutate({ to: share.user.email, as: next })}
            />
            <Button
              variant="ghost"
              size="sm"
              className="text-danger hover:bg-danger-soft hover:text-danger"
              onClick={() => revoke.mutate(share)}
              aria-label={`Remove ${share.user.name}`}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      {shares.data?.length === 0 && <p className="text-faint mt-1 text-sm">Not shared with anyone yet.</p>}

      <div className="border-line mt-6 flex items-center justify-between gap-3 border-t pt-4">
        <p className="text-faint text-xs">Only people listed above can open the link.</p>
        <Button size="sm" icon={<Link2 size={15} aria-hidden />} onClick={() => void copyLink()}>
          Copy link
        </Button>
      </div>
    </Dialog>
  )
}
