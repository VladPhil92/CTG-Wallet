import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  fmtUSD,
  fmtFiat,
  fmtCrypto,
  fmtCompact,
  fmtPercent,
  fmtDate,
  fmtDateGroup,
  isValidAddress,
  isValidUsername,
  isValidRecipient,
  shortenAddress,
  txLabel,
  txStatusLabel,
  txSign,
  copyToClipboard,
  generateTxId,
  groupBy
} from '../index'

describe('utils - Number Formatting', () => {
  describe('fmtUSD', () => {
    it('should format positive numbers', () => {
      expect(fmtUSD(1234.56)).toBe('$1,234.56')
    })

    it('should format zero', () => {
      expect(fmtUSD(0)).toBe('$0.00')
    })

    it('should format negative numbers', () => {
      expect(fmtUSD(-100.5)).toBe('-$100.50')
    })

    it('should format large numbers', () => {
      expect(fmtUSD(1000000)).toBe('$1,000,000.00')
    })

    it('should round to 2 decimals', () => {
      expect(fmtUSD(10.999)).toBe('$11.00')
    })
  })

  describe('fmtFiat', () => {
    it('should format COP', () => {
      const result = fmtFiat(1234567, 'COP')
      expect(result).toContain('$')
      // Accept both formats: 1234567 or 1.234.567 or 1,234,567
      expect(result.replace(/[.$,]/g, '')).toContain('1234567')
    })

    it('should format USD', () => {
      const result = fmtFiat(1234.56, 'USD')
      expect(result).toContain('$')
      // Accept formats with separators
      expect(result.replace(/[.$,]/g, '')).toContain('1235') // Rounded
    })

    it('should format EUR', () => {
      const result = fmtFiat(1234.56, 'EUR')
      expect(result).toContain('€')
    })

    it('should format MXN', () => {
      const result = fmtFiat(1234.56, 'MXN')
      expect(result).toContain('$')
    })

    it('should round to nearest integer', () => {
      const result = fmtFiat(1234.7, 'USD')
      // Remove separators and check for the number
      expect(result.replace(/[.$,]/g, '')).toContain('1235')
    })
  })

  describe('fmtCrypto', () => {
    it('should format normal crypto amounts', () => {
      expect(fmtCrypto('1234.5678')).toBe('1,234.5678')
    })

    it('should format zero', () => {
      expect(fmtCrypto('0')).toBe('0')
    })

    it('should format very small numbers in scientific notation', () => {
      const result = fmtCrypto('0.00001')
      expect(result).toContain('e')
    })

    it('should handle number input', () => {
      expect(fmtCrypto(100.5)).toBe('100.5')
    })

    it('should handle custom decimals', () => {
      expect(fmtCrypto('1234.123456', 2)).toBe('1,234.12')
    })

    it('should handle invalid input', () => {
      expect(fmtCrypto('invalid')).toBe('0')
    })

    it('should handle NaN', () => {
      expect(fmtCrypto(NaN)).toBe('0')
    })
  })

  describe('fmtCompact', () => {
    it('should format millions', () => {
      expect(fmtCompact(1500000)).toBe('1.5M')
    })

    it('should format thousands', () => {
      expect(fmtCompact(5500)).toBe('5.5K')
    })

    it('should format small numbers normally', () => {
      const result = fmtCompact(500, 'USD')
      expect(result).toContain('$')
    })

    it('should format exactly 1M', () => {
      expect(fmtCompact(1000000)).toBe('1.0M')
    })

    it('should format exactly 1K', () => {
      expect(fmtCompact(1000)).toBe('1.0K')
    })
  })

  describe('fmtPercent', () => {
    it('should format positive with sign', () => {
      expect(fmtPercent(5.678)).toBe('+5.68%')
    })

    it('should format negative', () => {
      expect(fmtPercent(-3.456)).toBe('-3.46%')
    })

    it('should format zero', () => {
      expect(fmtPercent(0)).toBe('0.00%')
    })

    it('should format without sign when requested', () => {
      expect(fmtPercent(5.678, false)).toBe('5.68%')
    })

    it('should round to 2 decimals', () => {
      expect(fmtPercent(12.3456)).toBe('+12.35%')
    })
  })
})

describe('utils - Date Formatting', () => {
  describe('fmtDate', () => {
    it('should show "Ahora" for recent timestamp', () => {
      const now = Date.now()
      expect(fmtDate(now)).toBe('Ahora')
    })

    it('should show minutes ago', () => {
      const fiveMinutesAgo = Date.now() - 5 * 60 * 1000
      expect(fmtDate(fiveMinutesAgo)).toBe('Hace 5m')
    })

    it('should show hours ago', () => {
      const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000
      expect(fmtDate(twoHoursAgo)).toBe('Hace 2h')
    })

    it('should show "Ayer" for yesterday', () => {
      const yesterday = Date.now() - 25 * 60 * 60 * 1000
      expect(fmtDate(yesterday)).toBe('Ayer')
    })
  })

  describe('fmtDateGroup', () => {
    it('should return "Hoy" for today', () => {
      const now = Date.now()
      expect(fmtDateGroup(now)).toBe('Hoy')
    })

    it('should return "Ayer" for yesterday', () => {
      const yesterday = Date.now() - 24 * 60 * 60 * 1000
      expect(fmtDateGroup(yesterday)).toBe('Ayer')
    })

    it('should return "Esta semana" for this week', () => {
      const threeDaysAgo = Date.now() - 3 * 24 * 60 * 60 * 1000
      expect(fmtDateGroup(threeDaysAgo)).toBe('Esta semana')
    })

    it('should return "Este mes" for this month', () => {
      const tenDaysAgo = Date.now() - 10 * 24 * 60 * 60 * 1000
      expect(fmtDateGroup(tenDaysAgo)).toBe('Este mes')
    })
  })
})

describe('utils - Validation', () => {
  describe('isValidAddress', () => {
    it('should validate correct address', () => {
      expect(isValidAddress('0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1')).toBe(true)
    })

    it('should reject invalid address', () => {
      expect(isValidAddress('invalid')).toBe(false)
    })

    it('should reject address without 0x', () => {
      expect(isValidAddress('742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1')).toBe(false)
    })
  })

  describe('isValidUsername', () => {
    it('should validate correct username', () => {
      expect(isValidUsername('@johndoe')).toBe(true)
    })

    it('should validate username with numbers', () => {
      expect(isValidUsername('@user123')).toBe(true)
    })

    it('should validate username with dots and underscores', () => {
      expect(isValidUsername('@user.name_123')).toBe(true)
    })

    it('should reject username without @', () => {
      expect(isValidUsername('johndoe')).toBe(false)
    })

    it('should reject too short username', () => {
      expect(isValidUsername('@ab')).toBe(false)
    })

    it('should reject username with spaces', () => {
      expect(isValidUsername('@john doe')).toBe(false)
    })
  })

  describe('isValidRecipient', () => {
    it('should accept valid address', () => {
      expect(isValidRecipient('0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1')).toBe(true)
    })

    it('should accept valid username', () => {
      expect(isValidRecipient('@johndoe')).toBe(true)
    })

    it('should reject invalid input', () => {
      expect(isValidRecipient('invalid')).toBe(false)
    })
  })

  describe('shortenAddress', () => {
    it('should shorten with default chars', () => {
      expect(shortenAddress('0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1'))
        .toBe('0x742d…a8F1')
    })

    it('should shorten with custom chars', () => {
      expect(shortenAddress('0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1', 6))
        .toBe('0x742d35…C1a8F1')
    })

    it('should return original for short addresses', () => {
      expect(shortenAddress('0x123')).toBe('0x123')
    })

    it('should handle empty string', () => {
      expect(shortenAddress('')).toBe('')
    })
  })
})

describe('utils - Transaction Helpers', () => {
  describe('txLabel', () => {
    it('should return correct labels', () => {
      expect(txLabel('send')).toBe('Enviado')
      expect(txLabel('receive')).toBe('Recibido')
      expect(txLabel('swap')).toBe('Swap')
      expect(txLabel('offramp')).toBe('Retiro a banco')
    })

    it('should return type for unknown', () => {
      expect(txLabel('unknown' as any)).toBe('unknown')
    })
  })

  describe('txStatusLabel', () => {
    it('should return correct status labels', () => {
      expect(txStatusLabel('pending')).toBe('Pendiente')
      expect(txStatusLabel('confirmed')).toBe('Confirmado')
      expect(txStatusLabel('failed')).toBe('Fallido')
    })
  })

  describe('txSign', () => {
    it('should return + for incoming', () => {
      expect(txSign('receive')).toBe('+')
      expect(txSign('buy')).toBe('+')
      expect(txSign('reward')).toBe('+')
    })

    it('should return - for outgoing', () => {
      expect(txSign('send')).toBe('-')
      expect(txSign('sell')).toBe('-')
      expect(txSign('offramp')).toBe('-')
    })

    it('should return ⇄ for swaps', () => {
      expect(txSign('swap')).toBe('⇄')
    })
  })
})

describe('utils - Misc', () => {
  describe('copyToClipboard', () => {
    it('should call navigator.clipboard.writeText', async () => {
      await copyToClipboard('test text')
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('test text')
    })
  })

  describe('generateTxId', () => {
    it('should generate unique IDs', () => {
      const id1 = generateTxId()
      const id2 = generateTxId()
      
      expect(id1).not.toBe(id2)
      expect(id1).toContain('tx-')
    })

    it('should have correct format', () => {
      const id = generateTxId()
      expect(id).toMatch(/^tx-\d+-[a-z0-9]+$/)
    })
  })

  describe('groupBy', () => {
    it('should group items by key', () => {
      const items = [
        { type: 'send', amount: 10 },
        { type: 'receive', amount: 20 },
        { type: 'send', amount: 30 },
      ]
      
      const grouped = groupBy(items, item => item.type)
      
      expect(grouped.send).toHaveLength(2)
      expect(grouped.receive).toHaveLength(1)
      expect(grouped.send[0].amount).toBe(10)
      expect(grouped.send[1].amount).toBe(30)
    })

    it('should handle empty array', () => {
      const grouped = groupBy([], () => 'key')
      expect(Object.keys(grouped)).toHaveLength(0)
    })

    it('should handle single item', () => {
      const items = [{ type: 'test', value: 1 }]
      const grouped = groupBy(items, item => item.type)
      
      expect(grouped.test).toHaveLength(1)
      expect(grouped.test[0].value).toBe(1)
    })
  })
})
