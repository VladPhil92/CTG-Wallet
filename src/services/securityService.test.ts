import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearPin,
  getPinLockRemainingMs,
  hasPin,
  setPin,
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

describe('securityService local PIN boundary', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage())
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

  it('persists a temporary lockout after five failed attempts', async () => {
    await setPin('4826')
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(verifyPin('0000')).resolves.toBe(false)
    }
    expect(getPinLockRemainingMs()).toBeGreaterThan(0)
    await expect(verifyPin('4826')).resolves.toBe(false)
  })

  it('clears the local verifier without exposing or recovering the old PIN', async () => {
    await setPin('4826')
    expect(hasPin()).toBe(true)
    clearPin()
    expect(hasPin()).toBe(false)
    await expect(verifyPin('4826')).resolves.toBe(false)
  })
})
