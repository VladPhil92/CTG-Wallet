/* eslint-disable react-refresh/only-export-components -- context hooks and configuration intentionally share the provider module */
import { createClient, type User } from '@supabase/supabase-js'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

const supabaseUrl = import.meta.env.VITE_CTG_ONE_SUPABASE_URL?.trim() ?? ''
const supabasePublicKey = (
  import.meta.env.VITE_CTG_ONE_SUPABASE_PUBLISHABLE_KEY?.trim()
  || import.meta.env.VITE_CTG_ONE_SUPABASE_ANON_KEY?.trim()
  || ''
)

export const isCanonicalAuthConfigured = Boolean(supabaseUrl && supabasePublicKey)

const canonicalSupabase = isCanonicalAuthConfigured
  ? createClient(supabaseUrl, supabasePublicKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        storageKey: 'ctg-one-wallet-auth',
      },
    })
  : null

export interface CanonicalAuthState {
  isConfigured: boolean
  isAuthenticated: boolean
  isLoading: boolean
  user: User | null
  accessToken: string | null
  signInWithPassword: (email: string, password: string) => Promise<void>
  reauthenticateWithPassword: (password: string) => Promise<void>
  signOut: () => Promise<void>
  getAccessToken: () => Promise<string | undefined>
}

const CanonicalAuthContext = createContext<CanonicalAuthState | null>(null)

function normalizeEmail(value: string) {
  return value.trim().toLowerCase()
}

export function CanonicalAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(isCanonicalAuthConfigured)

  const clearSession = useCallback(() => {
    setUser(null)
    setAccessToken(null)
  }, [])

  const validateSession = useCallback(async (token?: string | null) => {
    if (!canonicalSupabase) {
      clearSession()
      setIsLoading(false)
      return
    }

    const candidate = token ?? (await canonicalSupabase.auth.getSession()).data.session?.access_token ?? null
    if (!candidate) {
      clearSession()
      setIsLoading(false)
      return
    }

    const { data, error } = await canonicalSupabase.auth.getUser(candidate)
    if (error || !data.user) {
      clearSession()
      setIsLoading(false)
      return
    }

    setUser(data.user)
    setAccessToken(candidate)
    setIsLoading(false)
  }, [clearSession])

  useEffect(() => {
    if (!canonicalSupabase) return

    let mounted = true

    void canonicalSupabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      void validateSession(data.session?.access_token)
    })

    const { data: { subscription } } = canonicalSupabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return
      if (!session?.access_token) {
        clearSession()
        setIsLoading(false)
        return
      }
      void validateSession(session.access_token)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [clearSession, validateSession])

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    if (!canonicalSupabase) throw new Error('CTG One authentication is not configured')
    const normalized = normalizeEmail(email)
    if (!normalized || !password) throw new Error('Email and password are required')

    setIsLoading(true)
    const { data, error } = await canonicalSupabase.auth.signInWithPassword({
      email: normalized,
      password,
    })

    if (error || !data.session?.access_token) {
      setIsLoading(false)
      throw error ?? new Error('CTG One session was not created')
    }

    await validateSession(data.session.access_token)
  }, [validateSession])

  const reauthenticateWithPassword = useCallback(async (password: string) => {
    if (!canonicalSupabase) throw new Error('CTG One authentication is not configured')
    const currentUser = user
    const email = normalizeEmail(currentUser?.email ?? '')
    if (!currentUser?.id || !email || !password) {
      throw new Error('A current CTG One email identity and password are required')
    }

    const { data, error } = await canonicalSupabase.auth.signInWithPassword({ email, password })
    if (error || !data.session?.access_token || data.user?.id !== currentUser.id) {
      throw error ?? new Error('CTG One reauthentication failed')
    }

    await validateSession(data.session.access_token)
  }, [user, validateSession])

  const signOut = useCallback(async () => {
    if (canonicalSupabase) {
      const { error } = await canonicalSupabase.auth.signOut()
      if (error) throw error
    }
    clearSession()
  }, [clearSession])

  const getAccessToken = useCallback(async () => {
    if (!canonicalSupabase) return undefined
    const { data } = await canonicalSupabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return undefined
    return token
  }, [])

  const value = useMemo<CanonicalAuthState>(() => ({
    isConfigured: isCanonicalAuthConfigured,
    isAuthenticated: Boolean(user && accessToken),
    isLoading,
    user,
    accessToken,
    signInWithPassword,
    reauthenticateWithPassword,
    signOut,
    getAccessToken,
  }), [
    accessToken,
    getAccessToken,
    isLoading,
    reauthenticateWithPassword,
    signInWithPassword,
    signOut,
    user,
  ])

  return (
    <CanonicalAuthContext.Provider value={value}>
      {children}
    </CanonicalAuthContext.Provider>
  )
}

export function useCanonicalAuth() {
  const value = useContext(CanonicalAuthContext)
  if (!value) throw new Error('useCanonicalAuth must be used within CanonicalAuthProvider')
  return value
}
