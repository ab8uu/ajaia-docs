import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../authContext'

export default function Header({ children }: { children?: ReactNode }) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  return (
    <header className="sticky top-0 z-10 flex items-center gap-4 border-b border-stone-200 bg-white px-6 py-3">
      <Link to="/" className="text-lg font-semibold text-stone-900">
        Ajaia Docs
      </Link>
      <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>
      {user && (
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-stone-600 sm:inline">
            Signed in as <strong className="font-medium text-stone-800">{user.name}</strong>
          </span>
          <button
            onClick={() => {
              signOut()
              navigate('/')
            }}
            className="rounded-lg px-2 py-1 text-stone-600 hover:bg-stone-100">
            Sign out
          </button>
        </div>
      )}
    </header>
  )
}
