import { describe, it, expect, vi, afterEach } from 'vitest'
import { JsonRpcProvider } from 'ethers'
import {
  isValidPolygonAddress,
  shortenAddress,
  estimateGas,
  fetchTokenBalance,
  fetchAllBalances,
  fetchEvmBalance,
  getTransactionStatus,
  waitForTransaction,
  sendToken,
  getBrowserProvider,
} from '../blockchainService'
import { ASSETS } from '@/constants'
import type { AssetSymbol } from '@/types'

const ADDRESS = '0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1'
const TX = '0x' + 'ab'.repeat(32)

describe('blockchainService', () => {
  describe('isValidPolygonAddress', () => {
    it('should validate correct Polygon address', () => {
      const validAddress = '0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1'
      expect(isValidPolygonAddress(validAddress)).toBe(true)
    })

    it('should validate lowercase address', () => {
      const validAddress = '0x742d35cc6634c0532925a3b8d4c9e5d4b2c1a8f1'
      expect(isValidPolygonAddress(validAddress)).toBe(true)
    })

    it('should reject address without 0x prefix', () => {
      const invalidAddress = '742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1'
      expect(isValidPolygonAddress(invalidAddress)).toBe(false)
    })

    it('should reject address with wrong length', () => {
      const invalidAddress = '0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8'
      expect(isValidPolygonAddress(invalidAddress)).toBe(false)
    })

    it('should reject address with invalid characters', () => {
      const invalidAddress = '0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8GZ'
      expect(isValidPolygonAddress(invalidAddress)).toBe(false)
    })

    it('should reject empty string', () => {
      expect(isValidPolygonAddress('')).toBe(false)
    })

    it('should reject non-string input', () => {
      expect(isValidPolygonAddress(null as any)).toBe(false)
      expect(isValidPolygonAddress(undefined as any)).toBe(false)
    })
  })

  describe('shortenAddress', () => {
    const fullAddress = '0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1'

    it('should shorten address with default 4 chars', () => {
      const shortened = shortenAddress(fullAddress)
      expect(shortened).toBe('0x742d...a8F1')
    })

    it('should shorten address with custom char count', () => {
      const shortened = shortenAddress(fullAddress, 6)
      expect(shortened).toBe('0x742d35...C1a8F1')
    })

    it('should shorten address with 2 chars', () => {
      const shortened = shortenAddress(fullAddress, 2)
      expect(shortened).toBe('0x74...F1')
    })

    it('should return empty string for empty input', () => {
      expect(shortenAddress('')).toBe('')
    })

    it('should handle short addresses gracefully', () => {
      const shortAddress = '0x1234'
      const shortened = shortenAddress(shortAddress, 4)
      // Should still work even if address is too short
      expect(shortened).toContain('0x')
    })
  })

  // Note: estimateGas tests are skipped because they require a real RPC connection
  // which times out in CI environments. These should be tested in integration tests
  // with a proper mock provider or local blockchain.
  describe.skip('estimateGas (requires RPC)', () => {
    it('should return fallback gas estimate when provider unavailable', async () => {
      const gasEstimate = await estimateGas('POL', '1.0', '0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1')
      expect(gasEstimate).toBe('0.001')
    })

    it('should return string value for POL token', async () => {
      const gasEstimate = await estimateGas('POL', '1.0', '0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1')
      expect(typeof gasEstimate).toBe('string')
    })

    it('should return string value for ERC20 tokens', async () => {
      const gasEstimate = await estimateGas('USDC', '100', '0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1')
      expect(typeof gasEstimate).toBe('string')
    })
  })

  describe('RPC-backed reads (mocked provider)', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('fetchTokenBalance reads native POL balance from the provider', async () => {
      vi.spyOn(JsonRpcProvider.prototype, 'getBalance').mockResolvedValue(1_500_000_000_000_000_000n)
      expect(await fetchTokenBalance(ADDRESS, 'POL')).toBe('1.5')
    })

    it('fetchTokenBalance returns "0" for a non-Polygon asset without calling the RPC', async () => {
      const spy = vi.spyOn(JsonRpcProvider.prototype, 'getBalance')
      const nonPolygon = (Object.keys(ASSETS) as AssetSymbol[]).find(sym => ASSETS[sym].chainId !== 'polygon')
      if (!nonPolygon) return
      expect(await fetchTokenBalance(ADDRESS, nonPolygon)).toBe('0')
      expect(spy).not.toHaveBeenCalled()
    })

    // An RPC outage must never be presented as an empty wallet.
    it('fetchTokenBalance rejects when the RPC fails instead of returning "0"', async () => {
      vi.spyOn(JsonRpcProvider.prototype, 'getBalance').mockRejectedValue(new Error('rpc down'))
      await expect(fetchTokenBalance(ADDRESS, 'POL')).rejects.toThrow('rpc down')
    })

    it('fetchAllBalances omits failed reads and keeps successful ones', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      // Native POL succeeds; every ERC-20 read goes through eth_call and fails.
      vi.spyOn(JsonRpcProvider.prototype, 'getBalance').mockResolvedValue(1_000_000_000_000_000_000n)
      vi.spyOn(JsonRpcProvider.prototype, 'call').mockRejectedValue(new Error('rpc down'))
      const balances = await fetchAllBalances(ADDRESS)
      // A failed asset must be absent, never reported as a real "0".
      expect(balances).toEqual({ POL: '1.0' })
    })

    it('fetchAllBalances rejects when every read fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      vi.spyOn(JsonRpcProvider.prototype, 'getBalance').mockRejectedValue(new Error('rpc down'))
      await expect(fetchAllBalances(ADDRESS)).rejects.toThrow('failed for every asset')
    })

    it('fetchEvmBalance formats native balances and rejects on error', async () => {
      const spy = vi.spyOn(JsonRpcProvider.prototype, 'getBalance')
      spy.mockResolvedValueOnce(2_000_000_000_000_000_000n)
      expect(await fetchEvmBalance(ADDRESS, 'ethereum')).toBe('2.0')
      spy.mockRejectedValueOnce(new Error('rpc down'))
      await expect(fetchEvmBalance(ADDRESS, 'bnb')).rejects.toThrow('rpc down')
    })

    it('getTransactionStatus maps receipts to pending / confirmed / failed', async () => {
      const spy = vi.spyOn(JsonRpcProvider.prototype, 'getTransactionReceipt')
      spy.mockResolvedValueOnce(null)
      expect(await getTransactionStatus(TX)).toBe('pending')
      spy.mockResolvedValueOnce({ status: 1 } as never)
      expect(await getTransactionStatus(TX)).toBe('confirmed')
      spy.mockResolvedValueOnce({ status: 0 } as never)
      expect(await getTransactionStatus(TX)).toBe('failed')
    })

    it('getTransactionStatus stays pending (never confirmed) when the RPC errors', async () => {
      vi.spyOn(JsonRpcProvider.prototype, 'getTransactionReceipt').mockRejectedValue(new Error('rpc down'))
      expect(await getTransactionStatus(TX)).toBe('pending')
    })

    it('waitForTransaction fails closed on timeout, missing receipt or reverted status', async () => {
      const spy = vi.spyOn(JsonRpcProvider.prototype, 'waitForTransaction')
      spy.mockResolvedValueOnce(null)
      expect(await waitForTransaction(TX)).toBe('failed')
      spy.mockResolvedValueOnce({ status: 0 } as never)
      expect(await waitForTransaction(TX)).toBe('failed')
      spy.mockRejectedValueOnce(new Error('timeout'))
      expect(await waitForTransaction(TX)).toBe('failed')
      spy.mockResolvedValueOnce({ status: 1 } as never)
      expect(await waitForTransaction(TX)).toBe('confirmed')
    })
  })

  describe('legacy signing entry points stay disabled', () => {
    it('sendToken always rejects so no broadcast bypasses canonical intents', async () => {
      await expect(sendToken({} as never, 'POL', ADDRESS, '1')).rejects.toThrow('LEGACY_SEND_DISABLED_USE_CANONICAL_INTENT')
    })

    it('getBrowserProvider always rejects', async () => {
      await expect(getBrowserProvider()).rejects.toThrow('LEGACY_BROWSER_PROVIDER_DISABLED_USE_CANONICAL_SEND')
    })
  })
})
