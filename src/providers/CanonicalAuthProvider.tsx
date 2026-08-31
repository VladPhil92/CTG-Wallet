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
import { validateAccountPassword } from '@/security/passwordPolicy'

const supabaseUrl = import.meta.env.VITE_CTG_ONE_SUPABASE_URL?.trim() ?? ''
const supabasePublicKey = (
  import.meta.env.VITE_CTG_ONE_SUPABASE_PUBLISHABLE_KEY?.trim()
  || import.meta.env.VITE_CTG_ONE_SUPABASE_ANON_KEY?.trim()
  || ''
)

const DEFAULT_RECOVERY_URL = 'https://ctg-one-wallet.vercel.app/?ctg-recovery=1'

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

export type AuthenticatorAssuranceLevel = 'aal1' | 'aal2' | null

export interface CanonicalMfaFactor {
  id: string
  friendlyName?: string
  status: string
  createdAt?: string
}

export interface TotpEnrollment {
  factorId: string
  qrCode: string
  secret: string
  uri?: string
}

export interface CanonicalAuthState {
  isConfigured: boolean
  isAuthenticated: boolean
  isLoading: boolean
  user: User | null
  accessToken: string | null
  isPasswordRecovery: boolean
  accountSecurityLoading: boolean
  accountSecurityError: string | null
  currentAal: AuthenticatorAssuranceLevel
  nextAal: AuthenticatorAssuranceLevel
  mfaFactors: CanonicalMfaFactor[]
  signInWithPassword: (email: string, password: string, captchaToken?: string) => Promise<void>
  reauthenticateWithPassword: (password: string, captchaToken?: string) => Promise<void>
  requestPasswordReset: (email: string, captchaToken?: string) => Promise<void>
  completePasswordRecovery: (newPassword: string) => Promise<void>
  changePassword: (currentPassword: string, newPassword: string, captchaToken?: string) => Promise<void>
  refreshAccountSecurity: () => Promise<void>
  enrollTotp: () => Promise<TotpEnrollment>
  verifyTotpEnrollment: (factorId: string, code: string) => Promise<void>
  challengeMfa: (factorId: string, code: string) => Promise<void>
  unenrollTotp: (factorId: string) => Promise<void>
  signOutOtherSessions: () => Promise<void>
  signOut: () => Promise<void>
  getAccessToken: () => Promise<string | undefined>
}

const CanonicalAuthContext = createContext<CanonicalAuthState | null>(null)

function normalizeEmail(value: string) {
  return value.trim().toLowerCase()
}

function getRecoveryRedirectUrl() {
  const configured = import.meta.env.VITE_CTG_WALLET_RECOVERY_URL?.trim()
  if (configured) return configured
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/?ctg-recovery=1`
  }
  return DEFAULT_RECOVERY_URL
}

function normalizeTotpCode(value: string) {
  return value.replace(/\D/g, '').slice(0, 6)
}

type VerifiedClaims = {
  sub?: string
  amr?: Array<{ method?: string }>
}

function claimsAuthorizePasswordRecovery(claims: VerifiedClaims | null | undefined, userId?: string) {
  if (!claims?.sub || !userId || claims.sub !== userId || !Array.isArray(claims.amr)) return false
  return claims.amr.some((entry) => entry?.method === 'recovery')
}

export function CanonicalAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(isCanonicalAuthConfigured)
  // Password recovery is authorization state, not UX preference. It is set only
  // by Supabase's PASSWORD_RECOVERY event for the current in-memory flow and is
  // intentionally not restored from local/session storage or URL parameters.
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false)
  const [accountSecurityLoading, setAccountSecurityLoading] = useState(false)
  const [accountSecurityError, setAccountSecurityError] = useState<string | null>(null)
  const [currentAal, setCurrentAal] = useState<AuthenticatorAssuranceLevel>(null)
  const [nextAal, setNextAal] = useState<AuthenticatorAssuranceLevel>(null)
  const [mfaFactors, setMfaFactors] = useState<CanonicalMfaFactor[]>([])

  const clearAccountSecurity = useCallback(() => {
    setCurrentAal(null)
    setNextAal(null)
    setMfaFactors([])
    setAccountSecurityError(null)
    setAccountSecurityLoading(false)
  }, [])

  const clearSession = useCallback(() => {
    setUser(null)
    setAccessToken(null)
    clearAccountSecurity()
  }, [clearAccountSecurity])

  const setRecoveryMode = useCallback((active: boolean) => {
    setIsPasswordRecovery(active)
  }, [])

  const refreshAccountSecurity = useCallback(async () => {
    if (!canonicalSupabase) {
      clearAccountSecurity()
      return
    }

    setAccountSecurityLoading(true)
    setAccountSecurityError(null)
    try {
      const [aalResult, factorResult] = await Promise.all([
        canonicalSupabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        canonicalSupabase.auth.mfa.listFactors(),
      ])

      if (aalResult.error) throw aalResult.error
      if (factorResult.error) throw factorResult.error

      setCurrentAal((aalResult.data.currentLevel ?? null) as AuthenticatorAssuranceLevel)
      setNextAal((aalResult.data.nextLevel ?? null) as AuthenticatorAssuranceLevel)
      setMfaFactors((factorResult.data.totp ?? []).map((factor) => ({
        id: factor.id,
        friendlyName: factor.friendly_name ?? undefined,
        status: factor.status,
        createdAt: factor.created_at ?? undefined,
      })))
    } catch {
      setCurrentAal(null)
      setNextAal(null)
      setMfaFactors([])
      setAccountSecurityError('No fue posible verificar el nivel de seguridad de la cuenta.')
      throw new Error('CTG One account security state could not be verified')
    } finally {
      setAccountSecurityLoading(false)
    }
  }, [clearAccountSecurity])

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
    try {
      await refreshAccountSecurity()
    } catch {
      // AccountSecurityBoundary fails closed when this state cannot be verified.
    }
    setIsLoading(false)
  }, [clearSession, refreshAccountSecurity])

  useEffect(() => {
    if (!canonicalSupabase) return

    let mounted = true

    void canonicalSupabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      void validateSession(data.session?.access_token)
    })

    const { data: { subscription } } = canonicalSupabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return

      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true)
      if (event === 'SIGNED_OUT') setRecoveryMode(false)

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
  }, [clearSession, setRecoveryMode, validateSession])

  const signInWithPassword = useCallback(async (email: string, password: string, captchaToken?: string) => {
    if (!canonicalSupabase) throw new Error('CTG One authentication is not configured')
    const normalized = normalizeEmail(email)
    if (!normalized || !password) throw new Error('Email and password are required')

    setRecoveryMode(false)
    setIsLoading(true)
    const { data, error } = await canonicalSupabase.auth.signInWithPassword({
      email: normalized,
      password,
      options: captchaToken ? { captchaToken } : undefined,
    })

    if (error || !data.session?.access_token) {
      setIsLoading(false)
      throw error ?? new Error('CTG One session was not created')
    }

    await validateSession(data.session.access_token)
  }, [setRecoveryMode, validateSession])

  const reauthenticateWithPassword = useCallback(async (password: string, captchaToken?: string) => {
    if (!canonicalSupabase) throw new Error('CTG One authentication is not configured')
    const currentUser = user
    const email = normalizeEmail(currentUser?.email ?? '')
    if (!currentUser?.id || !email || !password) {
      throw new Error('A current CTG One email identity and password are required')
    }

    const { data, error } = await canonicalSupabase.auth.signInWithPassword({
      email,
      password,
      options: captchaToken ? { captchaToken } : undefined,
    })
    if (error || !data.session?.access_token || data.user?.id !== currentUser.id) {
      throw error ?? new Error('CTG One reauthentication failed')
    }

    await validateSession(data.session.access_token)
  }, [user, validateSession])

  const requestPasswordReset = useCallback(async (email: string, captchaToken?: string) => {
    if (!canonicalSupabase) throw new Error('CTG One authentication is not configured')
    const normalized = normalizeEmail(email)
    if (!normalized) throw new Error('Email is required')

    const { error } = await canonicalSupabase.auth.resetPasswordForEmail(normalized, {
      redirectTo: getRecoveryRedirectUrl(),
      captchaToken,
    })
    if (error) throw new Error('Password recovery request failed')
  }, [])

  const completePasswordRecovery = useCallback(async (newPassword: string) => {
    if (!canonicalSupabase || !isPasswordRecovery) {
      throw new Error('No verified password recovery session is active')
    }

    const policy = validateAccountPassword(newPassword)
    if (!policy.valid) throw new Error(policy.message ?? 'Password does not meet policy')

    const { data: claimsData, error: claimsError } = await canonicalSupabase.auth.getClaims()
    const claims = claimsData?.claims as VerifiedClaims | undefined
    if (claimsError || !claimsAuthorizePasswordRecovery(claims, user?.id)) {
      setRecoveryMode(false)
      throw new Error('Password recovery JWT is not authorized for this account')
    }

    const { error } = await canonicalSupabase.auth.updateUser({ password: newPassword })
    if (error) throw error

    setRecoveryMode(false)
    const { error: signOutError } = await canonicalSupabase.auth.signOut({ scope: 'global' })
    clearSession()
    if (signOutError) throw signOutError
  }, [clearSession, isPasswordRecovery, setRecoveryMode, user?.id])

  const signOutOtherSessions = useCallback(async () => {
    if (!canonicalSupabase) throw new Error('CTG One authentication is not configured')
    const { error } = await canonicalSupabase.auth.signOut({ scope: 'others' })
    if (error) throw error
  }, [])

  const changePassword = useCallback(async (currentPassword: string, newPassword: string, captchaToken?: string) => {
    if (!canonicalSupabase) throw new Error('CTG One authentication is not configured')
    const policy = validateAccountPassword(newPassword)
    if (!policy.valid) throw new Error(policy.message ?? 'Password does not meet policy')
    if (currentPassword === newPassword) throw new Error('New password must be different')

    await reauthenticateWithPassword(currentPassword, captchaToken)
    const { error } = await canonicalSupabase.auth.updateUser({
      password: newPassword,
      current_password: currentPassword,
    })
    if (error) throw error

    await signOutOtherSessions()
    await refreshAccountSecurity()
  }, [reauthenticateWithPassword, refreshAccountSecurity, signOutOtherSessions])

  const enrollTotp = useCallback(async (): Promise<TotpEnrollment> => {
    if (!canonicalSupabase) throw new Error('CTG One authentication is not configured')
    const { data, error } = await canonicalSupabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'CTG Wallet Authenticator',
    })
    if (error || !data?.id || !data.totp?.qr_code || !data.totp.secret) {
      throw error ?? new Error('TOTP enrollment could not be created')
    }

    return {
      factorId: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
      uri: data.totp.uri,
    }
  }, [])

  const verifyTotpEnrollment = useCallback(async (factorId: string, code: string) => {
    if (!canonicalSupabase) throw new Error('CTG One authentication is not configured')
    const normalizedCode = normalizeTotpCode(code)
    if (!factorId || normalizedCode.length !== 6) throw new Error('A valid TOTP code is required')

    const { data: challenge, error: challengeError } = await canonicalSupabase.auth.mfa.challenge({ factorId })
    if (challengeError || !challenge?.id) throw challengeError ?? new Error('MFA challenge failed')

    const { error: verifyError } = await canonicalSupabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code: normalizedCode,
    })
    if (verifyError) throw verifyError
    await refreshAccountSecurity()
  }, [refreshAccountSecurity])

  const challengeMfa = useCallback(async (factorId: string, code: string) => {
    if (!canonicalSupabase) throw new Error('CTG One authentication is not configured')
    const normalizedCode = normalizeTotpCode(code)
    if (!factorId || normalizedCode.length !== 6) throw new Error('A valid TOTP code is required')

    const { data: challenge, error: challengeError } = await canonicalSupabase.auth.mfa.challenge({ factorId })
    if (challengeError || !challenge?.id) throw challengeError ?? new Error('MFA challenge failed')

    const { error: verifyError } = await canonicalSupabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code: normalizedCode,
    })
    if (verifyError) throw verifyError
    await refreshAccountSecurity()
  }, [refreshAccountSecurity])

  const unenrollTotp = useCallback(async (factorId: string) => {
    if (!canonicalSupabase) throw new Error('CTG One authentication is not configured')
    const { error } = await canonicalSupabase.auth.mfa.unenroll({ factorId })
    if (error) throw error
    await refreshAccountSecurity()
  }, [refreshAccountSecurity])

  const signOut = useCallback(async () => {
    if (canonicalSupabase) {
      const { error } = await canonicalSupabase.auth.signOut({ scope: 'global' })
      if (error) throw error
    }
    setRecoveryMode(false)
    clearSession()
  }, [clearSession, setRecoveryMode])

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
    isPasswordRecovery,
    accountSecurityLoading,
    accountSecurityError,
    currentAal,
    nextAal,
    mfaFactors,
    signInWithPassword,
    reauthenticateWithPassword,
    requestPasswordReset,
    completePasswordRecovery,
    changePassword,
    refreshAccountSecurity,
    enrollTotp,
    verifyTotpEnrollment,
    challengeMfa,
    unenrollTotp,
    signOutOtherSessions,
    signOut,
    getAccessToken,
  }), [
    accessToken,
    accountSecurityError,
    accountSecurityLoading,
    challengeMfa,
    changePassword,
    completePasswordRecovery,
    currentAal,
    enrollTotp,
    getAccessToken,
    isLoading,
    isPasswordRecovery,
    mfaFactors,
    nextAal,
    reauthenticateWithPassword,
    refreshAccountSecurity,
    requestPasswordReset,
    signInWithPassword,
    signOut,
    signOutOtherSessions,
    unenrollTotp,
    user,
    verifyTotpEnrollment,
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
