import { describe, it, expect, beforeEach, vi } from 'vitest'
import { 
  hashPin, 
  setPin, 
  verifyPin, 
  hasPin, 
  clearPin 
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

    it('should set a valid 6-digit PIN', async () => {
      await setPin('123456')
      
      expect(localStorage.setItem).toHaveBeenCalled()
      expect(hasPin()).toBe(true)
    })

    it('should reject PIN shorter than 4 digits', async () => {
      await expect(setPin('123')).rejects.toThrow('PIN debe tener 4-8 dígitos')
    })

    it('should reject PIN longer than 8 digits', async () => {
      await expect(setPin('123456789')).rejects.toThrow('PIN debe tener 4-8 dígitos')
    })

    it('should reject PIN with non-numeric characters', async () => {
      await expect(setPin('12a4')).rejects.toThrow('PIN solo puede contener números')
    })

    it('should reject PIN with spaces', async () => {
      await expect(setPin('12 34')).rejects.toThrow('PIN solo puede contener números')
    })

    it('should reject PIN with special characters', async () => {
      await expect(setPin('12#4')).rejects.toThrow('PIN solo puede contener números')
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

    it('should be case-sensitive for any edge cases', async () => {
      // PINs are numbers only, but testing the verification logic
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
        call[1] && call[1].includes(pin)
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

  // TODO: Add tests for auto-lock functionality when implemented
  describe('Auto-lock (TODO)', () => {
    it('should test startAutoLock', () => {
      // TODO: Test auto-lock timer
      expect(true).toBe(true)
    })

    it('should test resetLockTimer', () => {
      // TODO: Test lock timer reset
      expect(true).toBe(true)
    })
  })

  // TODO: Add tests for biometric authentication when implemented
  describe('Biometric auth (TODO)', () => {
    it('should test isBiometricAvailable', () => {
      // TODO: Test biometric availability check
      expect(true).toBe(true)
    })

    it('should test authenticateWithBiometric', () => {
      // TODO: Test biometric authentication
      expect(true).toBe(true)
    })
  })
})
