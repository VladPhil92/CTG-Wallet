import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PrivyProvider } from '../PrivyProvider'
import { useIdentityLinkAllowed } from '../identityLinkEligibility'

const canary = vi.hoisted(() => vi.fn())

vi.mock('@privy-io/react-auth', () => ({
  PrivyProvider: ({ children }: { children: ReactNode }) => children,
  useLinkJwtAccount: () => ({ state: { status: 'initial' } }),
}))
vi.mock('@/services/canonicalIdentityCanaryApi', () => ({ getCanonicalIdentityCanary: canary }))
vi.mock('@/services/canonicalIdentityReadinessApi', () => ({
  getCanonicalIdentityReadiness: vi.fn(async () => ({})),
  firstCanonicalIdentityReadinessBlocker: () => null,
}))
vi.mock('@/services/privyCustomAuthReadiness', () => ({
  inspectCanonicalSupabaseJwtForPrivy: () => ({ ready: true, code: 'ready' }),
}))
vi.mock('../CanonicalAuthProvider', () => ({
  useCanonicalAuth: () => ({
    isLoading: false,
    isAuthenticated: true,
    accessToken: 'token',
    user: { id: 'user-1' },
  }),
}))

function Wallet() {
  return <p>wallet:{useIdentityLinkAllowed() ? 'can-link' : 'read-only'}</p>
}

describe('PrivyProvider identity preflight', () => {
  beforeEach(() => vi.stubEnv('VITE_PRIVY_JWT_AUTH_ENABLED', 'true'))
  afterEach(() => {
    cleanup()
    vi.unstubAllEnvs()
  })

  it.each([
    ['an account that cannot link yet', { eligible: false, state: 'not_eligible' }, 'wallet:read-only'],
    ['an eligible account', { eligible: true, state: 'ready_to_converge' }, 'wallet:can-link'],
  ])('serves the wallet to %s', async (_label, inspection, expected) => {
    canary.mockResolvedValue(inspection)
    render(<PrivyProvider><Wallet /></PrivyProvider>)
    expect(await screen.findByText(expected)).toBeTruthy()
  })
})
