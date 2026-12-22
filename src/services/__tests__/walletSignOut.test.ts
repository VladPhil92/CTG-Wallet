import { beforeEach, describe, expect, it, vi } from 'vitest'
import { signOutOfWallet } from '../walletSignOut'
import { hasBiometricCredential, hasPin, setPin } from '../securityService'
import { useWalletStore } from '@/store/walletStore'

function createMemoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    clear() { values.clear() },
    getItem(key: string) { return values.get(key) ?? null },
    key(index: number) { return Array.from(values.keys())[index] ?? null },
    removeItem(key: string) { values.delete(key) },
    setItem(key: string, value: string) { values.set(key, String(value)) },
  }
}

const USER = '123e4567-e89b-42d3-a456-426614174000'

function deps(overrides: Partial<Parameters<typeof signOutOfWallet>[0]> = {}) {
  const calls: string[] = []
  return {
    calls,
    deps: {
      canonicalSignOut: vi.fn(async () => { calls.push('canonical') }),
      privyLogout: vi.fn(async () => { calls.push('privy') }),
      userId: USER,
      queryClient: { clear: vi.fn(() => { calls.push('cache') }) },
      ...overrides,
    },
  }
}

describe('signOutOfWallet', () => {
  beforeEach(async () => {
    vi.stubGlobal('localStorage', createMemoryStorage())
    await setPin('4829')
    localStorage.setItem(`ctg_cred_${USER}`, 'credential')
    useWalletStore.setState({ isLocked: false })
  })

  it('ends the CTG One session first, then forgets this device, then ends Privy', async () => {
    const { deps: d, calls } = deps()
    const result = await signOutOfWallet(d)

    expect(calls).toEqual(['canonical', 'cache', 'privy'])
    expect(result.warnings).toEqual([])
    expect(hasPin()).toBe(false)
    expect(hasBiometricCredential(USER)).toBe(false)
    expect(useWalletStore.getState().isLocked).toBe(true)
    expect(useWalletStore.getState().user).toBeNull()
  })

  it('touches nothing local when CTG One refuses to sign out', async () => {
    const { deps: d } = deps({ canonicalSignOut: vi.fn(async () => { throw new Error('network') }) })

    await expect(signOutOfWallet(d)).rejects.toThrow('network')

    expect(hasPin()).toBe(true)
    expect(hasBiometricCredential(USER)).toBe(true)
    expect(useWalletStore.getState().isLocked).toBe(false)
    expect(d.queryClient.clear).not.toHaveBeenCalled()
    expect(d.privyLogout).not.toHaveBeenCalled()
  })

  it('does not fail the sign-out when Privy cannot log out, and reports it', async () => {
    const { deps: d } = deps({ privyLogout: vi.fn(async () => { throw new Error('privy down') }) })

    const result = await signOutOfWallet(d)

    expect(result.warnings).toEqual(['privy'])
    expect(hasPin()).toBe(false)
  })

  it('keeps cleaning up when one local step fails', async () => {
    const { deps: d } = deps({ queryClient: { clear: vi.fn(() => { throw new Error('boom') }) } })

    const result = await signOutOfWallet(d)

    expect(result.warnings).toEqual(['query-cache'])
    expect(hasPin()).toBe(false)
    expect(d.privyLogout).toHaveBeenCalledTimes(1)
  })

  it('skips the per-user biometric credential when there is no user id', async () => {
    const { deps: d } = deps({ userId: null })

    const result = await signOutOfWallet(d)

    expect(result.warnings).toEqual([])
    expect(hasBiometricCredential(USER)).toBe(true)
    expect(hasPin()).toBe(false)
  })
})
