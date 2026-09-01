import { describe, expect, it } from 'vitest'
import {
  armLegacyIdentityCheckpoint,
  clearLegacyIdentityCheckpoint,
  hasValidLegacyIdentityCheckpoint,
  isLegacyIdentityRefreshHoldActive,
  LEGACY_IDENTITY_CHECKPOINT_KEY,
  LEGACY_IDENTITY_CHECKPOINT_TTL_MS,
  LEGACY_IDENTITY_REFRESH_HOLD_QUERY_PARAM,
} from '../legacyIdentityContinuity'

class MemoryStorage {
  private readonly values = new Map<string, string>()

  getItem(key: string) {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.values.set(key, value)
  }

  removeItem(key: string) {
    this.values.delete(key)
  }
}

const USER_A = '11111111-1111-4111-8111-111111111111'
const USER_B = '22222222-2222-4222-8222-222222222222'

describe('legacy identity continuity checkpoint', () => {
  it('survives a remount for the same canonical user without persisting raw identity data', async () => {
    const storage = new MemoryStorage()
    const now = 1_788_267_000_000

    expect(await armLegacyIdentityCheckpoint(USER_A, storage, now)).toBe(true)
    expect(await hasValidLegacyIdentityCheckpoint(USER_A, storage, now + 5_000)).toBe(true)

    const raw = storage.getItem(LEGACY_IDENTITY_CHECKPOINT_KEY)
    expect(raw).toBeTruthy()
    expect(raw).not.toContain(USER_A)
    expect(raw).not.toContain('did:privy:')
    expect(raw).not.toContain('0x')
  })

  it('cannot be reused by a different CTG One user', async () => {
    const storage = new MemoryStorage()
    const now = 1_788_267_000_000

    await armLegacyIdentityCheckpoint(USER_A, storage, now)
    expect(await hasValidLegacyIdentityCheckpoint(USER_B, storage, now + 1_000)).toBe(false)
  })

  it('expires and removes stale continuity evidence', async () => {
    const storage = new MemoryStorage()
    const now = 1_788_267_000_000

    await armLegacyIdentityCheckpoint(USER_A, storage, now)
    expect(
      await hasValidLegacyIdentityCheckpoint(
        USER_A,
        storage,
        now + LEGACY_IDENTITY_CHECKPOINT_TTL_MS + 1,
      ),
    ).toBe(false)
    expect(storage.getItem(LEGACY_IDENTITY_CHECKPOINT_KEY)).toBeNull()
  })

  it('fails closed and removes malformed checkpoint state', async () => {
    const storage = new MemoryStorage()
    storage.setItem(LEGACY_IDENTITY_CHECKPOINT_KEY, '{not-json')

    expect(await hasValidLegacyIdentityCheckpoint(USER_A, storage, Date.now())).toBe(false)
    expect(storage.getItem(LEGACY_IDENTITY_CHECKPOINT_KEY)).toBeNull()
  })

  it('can be explicitly cleared after canonical persistence or a hard conflict', async () => {
    const storage = new MemoryStorage()
    await armLegacyIdentityCheckpoint(USER_A, storage, Date.now())

    clearLegacyIdentityCheckpoint(storage)
    expect(storage.getItem(LEGACY_IDENTITY_CHECKPOINT_KEY)).toBeNull()
  })

  it('accepts only a bounded unexpired PWA refresh hold', () => {
    const now = 1_788_267_000_000
    const validUntil = now + 60_000
    const expiredUntil = now - 1
    const forgedUntil = now + LEGACY_IDENTITY_CHECKPOINT_TTL_MS + 60_000

    expect(
      isLegacyIdentityRefreshHoldActive(
        `https://wallet.ctgone.com/?${LEGACY_IDENTITY_REFRESH_HOLD_QUERY_PARAM}=${validUntil}`,
        now,
      ),
    ).toBe(true)
    expect(
      isLegacyIdentityRefreshHoldActive(
        `https://wallet.ctgone.com/?${LEGACY_IDENTITY_REFRESH_HOLD_QUERY_PARAM}=${expiredUntil}`,
        now,
      ),
    ).toBe(false)
    expect(
      isLegacyIdentityRefreshHoldActive(
        `https://wallet.ctgone.com/?${LEGACY_IDENTITY_REFRESH_HOLD_QUERY_PARAM}=${forgedUntil}`,
        now,
      ),
    ).toBe(false)
    expect(
      isLegacyIdentityRefreshHoldActive('https://wallet.ctgone.com/', now),
    ).toBe(false)
  })
})
