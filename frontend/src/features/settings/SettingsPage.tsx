import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, KeyRound, LogOut, Monitor, Moon, Palette, PenLine, Sun, UserRound } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AppLayout } from '../../app/AppLayout'
import { api, queryKeys, type Me, type Preferences } from '../../shared/lib/api'
import {
  ACCENTS,
  useAccent,
  useFocusOnMount,
  usePageTitle,
  useTheme,
  type Accent,
  type ThemeChoice,
} from '../../shared/lib/hooks'
import { Alert } from '../../shared/ui/Alert'
import { Avatar } from '../../shared/ui/Avatar'
import { passwordProblem } from '../../shared/lib/password'
import { PasswordStrength } from '../../shared/ui/PasswordStrength'
import { Button } from '../../shared/ui/Button'
import { TextField } from '../../shared/ui/TextField'
import { useToast } from '../../shared/ui/Toast'
import { useAuth } from '../auth/authContext'

function Section({
  id,
  icon,
  title,
  description,
  children,
}: {
  id: string
  icon: ReactNode
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="border-line bg-surface shadow-card rounded-2xl border p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="bg-accent-soft text-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
          {icon}
        </span>
        <div>
          <h2 id={id} className="font-semibold">
            {title}
          </h2>
          <p className="text-muted text-sm">{description}</p>
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  )
}

/** A set of large radio cards; a native fieldset + radios, so keyboard and screen readers work as usual. */
function ChoiceGroup<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string
  name: string
  value: T
  options: { value: T; label: string; hint?: string; icon?: ReactNode; sample?: ReactNode }[]
  onChange: (value: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map((o) => (
          <label
            key={o.value}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors has-focus-visible:ring-4 has-focus-visible:ring-accent/25 ${
              value === o.value ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="accent-accent mt-0.5 h-4 w-4 shrink-0"
            />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-sm font-medium">
                {o.icon}
                {o.label}
              </span>
              {o.hint && <span className="text-faint block text-xs">{o.hint}</span>}
              {o.sample}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function ProfileSection({ user, onSaved }: { user: Me; onSaved: (me: Me) => void }) {
  const [name, setName] = useState(user.name)
  const [error, setError] = useState('')
  const save = useMutation({
    mutationFn: () => api.updateMe({ name }),
    onSuccess: (me) => {
      setName(me.name)
      onSaved(me)
    },
    onError: (err: Error) => setError(err.message),
  })
  const changed = name.trim() !== user.name

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      setError('Name cannot be empty.')
      return
    }
    setError('')
    save.mutate()
  }

  return (
    <Section
      id="profile-heading"
      icon={<UserRound size={18} aria-hidden />}
      title="Profile"
      description="How you appear to people you share documents with."
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="flex items-center gap-4">
          <Avatar name={name.trim() || user.name} size={52} />
          <div className="text-sm">
            <p className="font-medium">{name.trim() || user.name}</p>
            <p className="text-muted">{user.email}</p>
          </div>
        </div>
        <TextField
          label="Display name"
          value={name}
          maxLength={100}
          autoComplete="name"
          onChange={(e) => {
            setName(e.target.value)
            setError('')
          }}
          error={error}
        />
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={!changed} loading={save.isPending}>
            Save name
          </Button>
        </div>
      </form>
    </Section>
  )
}

function AppearanceSection() {
  const { choice, setChoice } = useTheme()
  const { accent, setAccent } = useAccent()
  return (
    <Section
      id="appearance-heading"
      icon={<Palette size={18} aria-hidden />}
      title="Appearance"
      description="Saved in this browser and applied straight away."
    >
      <ChoiceGroup<ThemeChoice>
        legend="Theme"
        name="theme"
        value={choice}
        onChange={setChoice}
        options={[
          { value: 'light', label: 'Light', icon: <Sun size={15} aria-hidden /> },
          { value: 'dark', label: 'Dark', icon: <Moon size={15} aria-hidden /> },
          {
            value: 'system',
            label: 'Match system',
            icon: <Monitor size={15} aria-hidden />,
            hint: 'Follows your device',
          },
        ]}
      />
      <ChoiceGroup<Accent>
        legend="Colour theme"
        name="accent"
        value={accent}
        onChange={setAccent}
        options={ACCENTS.map((a) => ({
          value: a.value,
          label: a.label,
          icon: <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-full" style={{ background: a.swatch }} />,
        }))}
      />
    </Section>
  )
}

function EditorSection({ user, onSaved }: { user: Me; onSaved: (me: Me) => void }) {
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const save = useMutation({
    mutationFn: (preferences: Preferences) => api.updateMe({ preferences }),
    onMutate: (preferences) => {
      onSaved({ ...user, preferences }) // apply at once; rolled back below if saving fails
      setStatus('Saving…')
    },
    onSuccess: (me) => {
      onSaved(me)
      setStatus('Preferences saved')
    },
    onError: (err: Error) => {
      onSaved(user)
      setStatus('')
      setError(err.message)
    },
  })
  const prefs = user.preferences
  const change = (next: Partial<Preferences>) => {
    setError('')
    save.mutate({ ...prefs, ...next })
  }

  return (
    <Section
      id="editor-heading"
      icon={<PenLine size={18} aria-hidden />}
      title="Editor"
      description="Saved to your account, so they follow you to any device."
    >
      <div className="space-y-5">
        <ChoiceGroup<Preferences['font']>
          legend="Document font"
          name="font"
          value={prefs.font}
          onChange={(font) => change({ font })}
          options={[
            {
              value: 'sans',
              label: 'Sans serif',
              sample: <span className="text-muted mt-1 block font-sans text-sm">Clear on screen</span>,
            },
            {
              value: 'serif',
              label: 'Serif',
              sample: <span className="text-muted mt-1 block font-serif text-sm">Classic, like print</span>,
            },
          ]}
        />
        <ChoiceGroup<Preferences['width']>
          legend="Page width"
          name="width"
          value={prefs.width}
          onChange={(width) => change({ width })}
          options={[
            { value: 'normal', label: 'Normal', hint: 'Comfortable line length' },
            { value: 'wide', label: 'Wide', hint: 'More text per line' },
          ]}
        />
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={prefs.spellcheck}
            onChange={(e) => change({ spellcheck: e.target.checked })}
            className="accent-accent mt-0.5 h-5 w-5 shrink-0"
          />
          <span className="text-sm">
            <span className="block font-medium">Check spelling while I type</span>
            <span className="text-faint block text-xs">Uses your browser&apos;s spell checker and language.</span>
          </span>
        </label>
        {error && <Alert tone="error">{error}</Alert>}
        <p role="status" className="text-faint text-xs">
          {status}
        </p>
      </div>
    </Section>
  )
}

function SecuritySection({ user }: { user: Me }) {
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ next?: string; confirm?: string; form?: string }>({})
  const change = useMutation({
    mutationFn: () => api.changePassword(current, next),
    onSuccess: () => {
      setCurrent('')
      setNext('')
      setConfirm('')
      toast('Password changed')
    },
    onError: (err: Error) => setErrors({ form: err.message }),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const found: typeof errors = {}
    const problem = passwordProblem(next, user.name, user.email)
    if (problem) found.next = problem
    if (confirm !== next) found.confirm = 'The two new passwords do not match.'
    if (!current) found.form = 'Enter your current password.'
    setErrors(found)
    if (Object.keys(found).length === 0) change.mutate()
  }

  return (
    <Section
      id="security-heading"
      icon={<KeyRound size={18} aria-hidden />}
      title="Password"
      description="Change the password you use to sign in."
    >
      {user.is_demo ? (
        <Alert tone="info">
          This is a shared demo account, so its password stays <strong>demo1234</strong> for every reviewer. Sign out
          and choose <strong>Create an account</strong> to try changing a password.
        </Alert>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <TextField
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="New password"
              type="password"
              autoComplete="new-password"
              hint="12+ characters, or 8+ mixing letters, numbers and symbols."
              value={next}
              onChange={(e) => setNext(e.target.value)}
              error={errors.next}
            />
            <PasswordStrength id="new-password-strength" password={next} name={user.name} email={user.email} />
            <TextField
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              error={errors.confirm}
            />
          </div>
          {errors.form && <Alert tone="error">{errors.form}</Alert>}
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={change.isPending}>
              Change password
            </Button>
          </div>
        </form>
      )}
    </Section>
  )
}

export default function SettingsPage() {
  usePageTitle('Settings')
  const { user, updateUser, signOut } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const heading = useFocusOnMount<HTMLHeadingElement>()
  const documents = useQuery({ queryKey: queryKeys.documents, queryFn: api.listDocuments })
  if (!user) return null

  const owned = documents.data?.owned.length ?? 0
  const shared = documents.data?.shared.length ?? 0
  const starred = documents.data
    ? [...documents.data.owned, ...documents.data.shared].filter((d) => d.starred).length
    : 0

  return (
    <AppLayout>
      <main id="main" className="relative flex-1">
        <div aria-hidden className="hero-glow pointer-events-none absolute inset-x-0 top-0 h-60" />
        <div className="relative mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
          <Link to="/" className="text-muted hover:text-ink inline-flex items-center gap-1.5 text-sm">
            <ArrowLeft size={15} aria-hidden /> All documents
          </Link>
          <h1 ref={heading} tabIndex={-1} className="font-display mt-3 text-3xl font-semibold outline-none">
            Settings
          </h1>
          <p className="text-muted mt-1 text-sm">Manage your profile, preferences and password.</p>

          {documents.data && (
            <dl className="mt-6 grid grid-cols-3 gap-3">
              {[
                ['Documents you own', owned],
                ['Shared with you', shared],
                ['Starred', starred],
              ].map(([label, count]) => (
                <div key={label} className="border-line bg-surface shadow-card rounded-2xl border p-4">
                  <dt className="text-faint text-xs">{label}</dt>
                  <dd className="font-display mt-1 text-2xl font-semibold">
                    {new Intl.NumberFormat().format(Number(count))}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          <div className="stagger mt-6 space-y-5">
            <ProfileSection
              user={user}
              onSaved={(me) => {
                updateUser(me)
                toast('Name updated')
              }}
            />
            <AppearanceSection />
            <EditorSection user={user} onSaved={updateUser} />
            <SecuritySection user={user} />
            <div className="flex justify-end">
              <Button
                variant="secondary"
                icon={<LogOut size={16} aria-hidden />}
                onClick={() => {
                  signOut()
                  navigate('/')
                }}
              >
                Sign out
              </Button>
            </div>
          </div>
        </div>
      </main>
    </AppLayout>
  )
}
