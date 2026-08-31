import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearPin,
  getPinLockRemainingMs,
  getPinSecurityState,
  hasPin,
  setPin,
  startAutoLock,
  stopAutoLock,
  verifyPin,
} from './securityService'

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

const AUTO_LOCK_EVENTS = new Set(['click', 'keydown', 'touchstart', 'mousemove'])

describe('securityService local PIN boundary', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage())
  })

  afterEach(() => {
    stopAutoLock()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('fails closed when no PIN material exists', async () => {
    expect(hasPin()).toBe(false)
    await expect(verifyPin('1234')).resolves.toBe(false)
  })

  it('accepts only the single enrolled PIN and rejects every other tested combination', async () => {
    await setPin('4826')
    await expect(verifyPin('4826')).resolves.toBe(true)
    await expect(verifyPin('0000')).resolves.toBe(false)
    await expect(verifyPin('4825')).resolves.toBe(false)
    await expect(verifyPin('9999')).resolves.toBe(false)
  })

  it('requires an exact four-digit PIN at enrollment', async () => {
    await expect(setPin('123')).rejects.toThrow('exactamente 4 dígitos')
    await expect(setPin('12345')).rejects.toThrow('exactamente 4 dígitos')
    await expect(setPin('12a4')).rejects.toThrow('exactamente 4 dígitos')
  })

  it('exposes the persisted failure count as the single UI lockout source', async () => {
    await setPin('4826')
    await expect(verifyPin('0000')).resolves.toBe(false)
    await expect(verifyPin('1111')).resolves.toBe(false)

    expect(getPinSecurityState()).toMatchObject({
      failedAttempts: 2,
      attemptsRemaining: 3,
      lockedUntil: null,
      lockRemainingMs: 0,
    })
  })

  it('persists a temporary lockout after five failed attempts', async () => {
    await setPin('4826')
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(verifyPin('0000')).resolves.toBe(false)
    }
    expect(getPinLockRemainingMs()).toBeGreaterThan(0)
    expect(getPinSecurityState()).toMatchObject({ failedAttempts: 5, attemptsRemaining: 0 })
    await expect(verifyPin('4826')).resolves.toBe(false)
  })

  it('releases the persisted lockout after the cooldown', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-31T13:00:00Z'))

    await setPin('4826')
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(verifyPin('0000')).resolves.toBe(false)
    }
    expect(getPinSecurityState().lockRemainingMs).toBeGreaterThan(0)

    vi.setSystemTime(new Date('2026-08-31T13:05:01Z'))
    expect(getPinSecurityState()).toMatchObject({
      failedAttempts: 0,
      attemptsRemaining: 5,
      lockedUntil: null,
      lockRemainingMs: 0,
    })
    await expect(verifyPin('4826')).resolves.toBe(true)
  })

  it('clears the local verifier without exposing or recovering the old PIN', async () => {
    await setPin('4826')
    expect(hasPin()).toBe(true)
    clearPin()
    expect(hasPin()).toBe(false)
    await expect(verifyPin('4826')).resolves.toBe(false)
  })

  it('keeps auto-lock listeners single-instance across remounts and cleans them up', () => {
    vi.useFakeTimers()
    const addSpy = vi.spyOn(window, 'addEventListener')
    const removeSpy = vi.spyOn(window, 'removeEventListener')

    startAutoLock(() => undefined)
    const firstAdds = addSpy.mock.calls.filter(([eventName]) => AUTO_LOCK_EVENTS.has(String(eventName))).length
    expect(firstAdds).toBe(4)

    startAutoLock(() => undefined)
    const remountRemovals = removeSpy.mock.calls.filter(([eventName]) => AUTO_LOCK_EVENTS.has(String(eventName))).length
    expect(remountRemovals).toBe(4)

    stopAutoLock()
    const finalRemovals = removeSpy.mock.calls.filter(([eventName]) => AUTO_LOCK_EVENTS.has(String(eventName))).length
    expect(finalRemovals).toBe(8)
  })
})
