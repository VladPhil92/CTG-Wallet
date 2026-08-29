/**
 * Authentication Service
 * 
 * Re-exports all auth hooks from the adapter layer.
 * This file exists so the rest of the app imports from '@/services/authService'
 * regardless of whether we're in demo mode or real Privy mode.
 * 
 * The actual implementation lives in authAdapter.ts.
 */

export {
  useAuth,
  useWalletSigner,
  useOnboardingStatus,
  type AuthState,
} from './authAdapter'
