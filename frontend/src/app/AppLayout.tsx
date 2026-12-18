import { LogOut, Moon, Settings, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/authContext'
import { useAccent, useTheme } from '../shared/lib/hooks'
import { Avatar } from '../shared/ui/Avatar'
import { IconButton } from '../shared/ui/Button'
import { Logo } from '../shared/ui/Logo'

/** Top bar shared by every signed-in page. `center` holds page-specific controls. */
export function AppLayout({ center, children }: { center?: ReactNode; children: ReactNode }) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const { theme, toggle: toggleTheme } = useTheme()
  useAccent()

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-line bg-surface/90 sticky top-0 z-20 flex h-14 items-center gap-3 border-b px-4 backdrop-blur sm:px-6">
        <Link to="/" aria-label="Ajaia Docs, all documents" className="rounded-lg">
          <Logo />
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-3">{center}</div>
        <IconButton
          label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          icon={theme === 'dark' ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
          onClick={toggleTheme}
        />
        {user && (
          <div className="flex items-center gap-2">
            <Link
              to="/settings"
              title="Account settings"
              className="hover:bg-raised flex items-center gap-2 rounded-lg py-1 pr-2 pl-1 text-sm"
            >
              <Avatar name={user.name} size={28} />
              <span className="text-muted hidden sm:inline">
                <span className="sr-only">Signed in as </span>
                {user.name}
              </span>
              <span className="sr-only">, account settings</span>
              <Settings size={15} aria-hidden className="text-faint hidden sm:block" />
            </Link>
            <IconButton
              label="Sign out"
              icon={<LogOut size={17} aria-hidden />}
              onClick={() => {
                signOut()
                navigate('/')
              }}
            />
          </div>
        )}
      </header>
      {children}
    </div>
  )
}
