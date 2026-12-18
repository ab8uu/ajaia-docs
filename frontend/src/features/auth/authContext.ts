import { createContext, useContext } from 'react'
import type { Me } from '../../shared/lib/api'

export interface AuthState {
  user: Me | null
  restoring: boolean
  signIn: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  /** Replace the signed-in user's details after they change them in settings. */
  updateUser: (user: Me) => void
  signOut: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
