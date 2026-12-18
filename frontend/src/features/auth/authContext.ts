import { createContext, useContext } from 'react'
import type { User } from '../../shared/lib/api'

export interface AuthState {
  user: User | null
  restoring: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
