import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  hashPin,
  setPin,
  verifyPin,
  hasPin,
  clearPin,
  startAutoLock,
  resetLockTimer,
  stopAutoLock,
  isBiometricSupported,
  authenticateWithBiometric,
  hasBiometricCredential,
  clearBiometricCredential,
} from '../securityService'

describe('securityService', () => {
  // Clear localStorage before each test
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  describe('hashPin', () => {
    it('should hash a PIN', async () => {
      const pin = '1234'
      const hash = await hashPin(pin)

      expect(hash).toBeDefined()
      expect(typeof hash).toBe('string')
      expect(hash.length).toBeGreaterThan(0)
    })

    it('should produce different hashes for different PINs', async () => {
      const hash1 = await hashPin('1234')
      const hash2 = await hashPin('5678')

      expect(hash1).not.toBe(hash2)
    })

    it('should produce consistent hashes for same PIN (with same salt)', async () => {
      // Set a fixed salt
      localStorage.setItem('ctg_device_salt', 'fixed_salt_for_testing')

      const hash1 = await hashPin('1234')
      const hash2 = await hashPin('1234')

      expect(hash1).toBe(hash2)
    })
  })

  describe('setPin', () => {
    it('should set a valid 4-digit PIN', async () => {
      await setPin('1234')

      expect(localStorage.setItem).toHaveBeenCalled()
      expect(hasPin()).toBe(true)
    })

    it('should reject a 6-digit PIN', async () => {
      await expect(setPin('123456')).rejects.toThrow('PIN debe tener exactamente 4 dígitos.')
    })

    it('should reject PIN shorter than 4 digits', async () => {
      await expect(setPin('123')).rejects.toThrow('PIN debe tener exactamente 4 dígitos.')
    })

    it('should reject PIN longer than 4 digits', async () => {
      await expect(setPin('12345')).rejects.toThrow('PIN debe tener exactamente 4 dígitos.')
    })

    it('should reject PIN with non-numeric characters', async () => {
      await expect(setPin('12a4')).rejects.toThrow('PIN debe tener exactamente 4 dígitos.')
    })

    it('should reject PIN with spaces', async () => {
      await expect(setPin('12 4')).rejects.toThrow('PIN debe tener exactamente 4 dígitos.')
    })

    it('should reject PIN with special characters', async () => {
      await expect(setPin('12#4')).rejects.toThrow('PIN debe tener exactamente 4 dígitos.')
    })
  })

  describe('verifyPin', () => {
    it('should verify correct PIN', async () => {
      const pin = '1234'
      await setPin(pin)

      const isValid = await verifyPin(pin)
      expect(isValid).toBe(true)
    })

    it('should reject incorrect PIN', async () => {
      await setPin('1234')

      const isValid = await verifyPin('5678')
      expect(isValid).toBe(false)
    })

    it('should return false when no PIN is set', async () => {
      const isValid = await verifyPin('1234')
      expect(isValid).toBe(false)
    })

    it('should verify the exact numeric PIN', async () => {
      await setPin('1234')

      const isValid = await verifyPin('1234')
      expect(isValid).toBe(true)
    })
  })

  describe('hasPin', () => {
    it('should return false when no PIN is set', () => {
      expect(hasPin()).toBe(false)
    })

    it('should return true after PIN is set', async () => {
      await setPin('1234')
      expect(hasPin()).toBe(true)
    })

    it('should return false after PIN is cleared', async () => {
      await setPin('1234')
      expect(hasPin()).toBe(true)

      clearPin()
      expect(hasPin()).toBe(false)
    })
  })

  describe('clearPin', () => {
    it('should clear PIN from localStorage', async () => {
      await setPin('1234')
      expect(hasPin()).toBe(true)

      clearPin()
      expect(hasPin()).toBe(false)
      expect(localStorage.removeItem).toHaveBeenCalledWith('ctg_pin_hash')
    })

    it('should clear device salt', async () => {
      await setPin('1234')

      clearPin()
      expect(localStorage.removeItem).toHaveBeenCalledWith('ctg_device_salt')
    })

    it('should not throw error if no PIN exists', () => {
      expect(() => clearPin()).not.toThrow()
    })
  })

  describe('PIN security', () => {
    it('should not store PIN in plain text', async () => {
      const pin = '1234'
      await setPin(pin)

      // Check that localStorage doesn't contain the plain PIN
      const calls = (localStorage.setItem as any).mock.calls
      const containsPlainPin = calls.some((call: any[]) =>
        call[1] && call[1].includes(pin),
      )

      // The hash should not contain the plain PIN
      expect(containsPlainPin).toBe(false)
    })

    it('should use salt in hashing', async () => {
      // Verify that different devices produce different hashes
      localStorage.setItem('ctg_device_salt', 'salt1')
      const hash1 = await hashPin('1234')

      localStorage.setItem('ctg_device_salt', 'salt2')
      const hash2 = await hashPin('1234')

      expect(hash1).not.toBe(hash2)
    })
  })

  describe('Edge cases', () => {
    it('should handle PIN change', async () => {
      await setPin('1234')
      expect(await verifyPin('1234')).toBe(true)

      await setPin('5678')
      expect(await verifyPin('1234')).toBe(false)
      expect(await verifyPin('5678')).toBe(true)
    })

    it('should handle multiple verify attempts', async () => {
      await setPin('1234')

      expect(await verifyPin('0000')).toBe(false)
      expect(await verifyPin('1111')).toBe(false)
      expect(await verifyPin('2222')).toBe(false)
      expect(await verifyPin('1234')).toBe(true)
    })
  })

  describe('Auto-lock', () => {
    const LOCK_MS = 5 * 60 * 1000

    beforeEach(() => vi.useFakeTimers())
    afterEach(() => {
      stopAutoLock()
      vi.useRealTimers()
    })

    it('locks after 5 minutes of inactivity', () => {
      const onLock = vi.fn()
      startAutoLock(onLock)
      vi.advanceTimersByTime(LOCK_MS - 1)
      expect(onLock).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1)
      expect(onLock).toHaveBeenCalledTimes(1)
    })

    it('user activity restarts the countdown', () => {
      const onLock = vi.fn()
      startAutoLock(onLock)
      vi.advanceTimersByTime(LOCK_MS - 1000)
      window.dispatchEvent(new Event('keydown'))
      vi.advanceTimersByTime(LOCK_MS - 1000)
      expect(onLock).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1000)
      expect(onLock).toHaveBeenCalledTimes(1)
    })

    it('resetLockTimer without an active session does not schedule a lock', () => {
      const onLock = vi.fn()
      resetLockTimer()
      vi.advanceTimersByTime(LOCK_MS * 2)
      expect(onLock).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)
    })

    it('stopAutoLock cancels the timer and removes activity listeners', () => {
      const onLock = vi.fn()
      startAutoLock(onLock)
      stopAutoLock()
      window.dispatchEvent(new Event('click'))
      vi.advanceTimersByTime(LOCK_MS * 2)
      expect(onLock).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)
    })

    it('restarting replaces the previous session so only the latest callback fires', () => {
      const first = vi.fn()
      const second = vi.fn()
      startAutoLock(first)
      startAutoLock(second)
      vi.advanceTimersByTime(LOCK_MS)
      expect(first).not.toHaveBeenCalled()
      expect(second).toHaveBeenCalledTimes(1)
    })
  })

  describe('Biometric auth (WebAuthn)', () => {
    afterEach(() => {
      vi.unstubAllGlobals()
      localStorage.clear()
    })

    function stubWebAuthn(available: boolean, get = vi.fn().mockResolvedValue({ id: 'ok' })) {
      vi.stubGlobal('PublicKeyCredential', { isUserVerifyingPlatformAuthenticatorAvailable: vi.fn().mockResolvedValue(available) })
      Object.defineProperty(navigator, 'credentials', { value: { get, create: vi.fn() }, configurable: true })
      return get
    }

    it('reports unsupported when WebAuthn is missing', async () => {
      vi.stubGlobal('PublicKeyCredential', undefined)
      expect(await isBiometricSupported()).toBe(false)
    })

    it('reports platform authenticator availability', async () => {
      stubWebAuthn(true)
      expect(await isBiometricSupported()).toBe(true)
      stubWebAuthn(false)
      expect(await isBiometricSupported()).toBe(false)
    })

    it('authentication fails closed without a registered credential', async () => {
      const get = stubWebAuthn(true)
      expect(await authenticateWithBiometric('user-1')).toBe(false)
      expect(get).not.toHaveBeenCalled()
    })

    it('authentication fails closed when the platform authenticator is unavailable', async () => {
      const get = stubWebAuthn(false)
      localStorage.setItem('ctg_cred_user-1', btoa('credential'))
      expect(await authenticateWithBiometric('user-1')).toBe(false)
      expect(get).not.toHaveBeenCalled()
    })

    it('authentication succeeds with a stored credential and a user-verified assertion', async () => {
      const get = stubWebAuthn(true)
      localStorage.setItem('ctg_cred_user-1', btoa('credential'))
      expect(await authenticateWithBiometric('user-1')).toBe(true)
      expect(get).toHaveBeenCalledOnce()
    })

    it('authentication fails closed when the user cancels or the API throws', async () => {
      localStorage.setItem('ctg_cred_user-1', btoa('credential'))
      stubWebAuthn(true, vi.fn().mockRejectedValue(new Error('NotAllowedError')))
      expect(await authenticateWithBiometric('user-1')).toBe(false)
      stubWebAuthn(true, vi.fn().mockResolvedValue(null))
      expect(await authenticateWithBiometric('user-1')).toBe(false)
    })

    it('tracks and clears credentials per user', () => {
      localStorage.setItem('ctg_cred_user-1', 'x')
      expect(hasBiometricCredential('user-1')).toBe(true)
      expect(hasBiometricCredential('user-2')).toBe(false)
      clearBiometricCredential('user-1')
      expect(hasBiometricCredential('user-1')).toBe(false)
    })
  })
})
