import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { apiClient, type User } from '../services/apiClient'

const AuthContext = createContext<{
  user: User | null
  loading: boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}>({ user: null, loading: true, refresh: async () => {}, signOut: async () => {} })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = async () => {
    try {
      const { user } = await apiClient.me()
      setUser(user)
    } catch {
      setUser(null)
    } finally {
      setLoading(false)
    }
  }

  const signOut = async () => {
    await apiClient.logout().catch(() => undefined)
    setUser(null)
  }

  useEffect(() => { void refresh() }, [])

  return <AuthContext.Provider value={{ user, loading, refresh, signOut }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
