import { passwordProblem, passwordScore } from '../lib/password'

const LABELS = ['', 'Too weak', 'Fair', 'Good', 'Strong']
const COLOURS = ['', 'bg-danger', 'bg-warn', 'bg-accent', 'bg-ok']

/** Strength meter shown under a new-password field. The text is the accessible part; the bar is decoration. */
export function PasswordStrength({
  password,
  name,
  email,
  id,
}: {
  password: string
  name?: string
  email?: string
  id: string
}) {
  if (!password) return null
  const score = passwordScore(password, name, email)
  const problem = passwordProblem(password, name, email)
  return (
    <div id={id} className="mt-2" aria-live="polite">
      <div className="flex gap-1" aria-hidden>
        {[1, 2, 3, 4].map((step) => (
          <span key={step} className={`h-1.5 flex-1 rounded-full ${step <= score ? COLOURS[score] : 'bg-raised'}`} />
        ))}
      </div>
      <p className="text-muted mt-1.5 text-xs">
        <span className="text-ink font-medium">Password strength: {LABELS[score]}.</span>
        {problem ? ` ${problem}` : ''}
      </p>
    </div>
  )
}
