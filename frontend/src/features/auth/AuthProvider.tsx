import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, SIGNED_OUT_EVENT, tokenStore, type Me } from '../../shared/lib/api'
import { AuthContext } from './authContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<Me | null>(null)
  const [restoring, setRestoring] = useState(() => Boolean(tokenStore.get()))

  // Restore the session after a refresh.
  useEffect(() => {
    if (!tokenStore.get()) return
    api
      .me()
      .then(setUser)
      .catch(() => tokenStore.clear())
      .finally(() => setRestoring(false))
  }, [])

  // Any 401 from the API (expired token) signs the user out.
  useEffect(() => {
    const onSignedOut = () => setUser(null)
    window.addEventListener(SIGNED_OUT_EVENT, onSignedOut)
    return () => window.removeEventListener(SIGNED_OUT_EVENT, onSignedOut)
  }, [])

  const start = useCallback(
    ({ token, user: signedIn }: { token: string; user: Me }) => {
      queryClient.clear() // never show the previous user's cached documents
      tokenStore.set(token)
      setUser(signedIn)
    },
    [queryClient],
  )
  const signIn = useCallback(
    async (email: string, password: string) => start(await api.login(email, password)),
    [start],
  )
  const register = useCallback(
    async (name: string, email: string, password: string) => start(await api.register(name, email, password)),
    [start],
  )

  const signOut = useCallback(() => {
    tokenStore.clear()
    queryClient.clear()
    setUser(null)
  }, [queryClient])

  return <AuthContext.Provider value={{ user, restoring, signIn, register, updateUser: setUser, signOut }}>{children}</AuthContext.Provider>
}
