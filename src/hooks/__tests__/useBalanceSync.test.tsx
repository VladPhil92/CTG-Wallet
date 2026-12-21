import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('@/services/blockchainService', () => ({
  fetchAllBalances: vi.fn(),
  fetchEvmBalance: vi.fn(),
  waitForTransaction: vi.fn(),
  sendToken: vi.fn(),
}))

import { fetchAllBalances } from '@/services/blockchainService'
import { useBalanceSync } from '../index'
import { useWalletStore } from '@/store/walletStore'
import type { WalletUser } from '@/types'

const wrapper = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

describe('useBalanceSync', () => {
  beforeEach(() => {
    vi.mocked(fetchAllBalances).mockReset()
    useWalletStore.setState({
      user: { address: '0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1' } as unknown as WalletUser,
    })
    useWalletStore.getState().setBalance('POL', {
      symbol: 'POL', balance: '5.0', price: 1, balanceUSD: 5, priceChange24h: 0,
    })
  })

  it('writes balances that were read successfully', async () => {
    vi.mocked(fetchAllBalances).mockResolvedValue({ POL: '7.5' })
    const { result } = renderHook(() => useBalanceSync(), { wrapper: wrapper(newClient()) })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(useWalletStore.getState().balances.POL.balance).toBe('7.5')
  })

  it('keeps the last known balance for an asset whose read failed', async () => {
    // POL is absent from the result: its read failed. It must not become "0".
    vi.mocked(fetchAllBalances).mockResolvedValue({ USDC: '12.0' })
    const { result } = renderHook(() => useBalanceSync(), { wrapper: wrapper(newClient()) })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(useWalletStore.getState().balances.USDC.balance).toBe('12.0')
    expect(useWalletStore.getState().balances.POL.balance).toBe('5.0')
  })

  it('leaves every balance untouched when all reads fail', async () => {
    vi.mocked(fetchAllBalances).mockRejectedValue(new Error('Polygon balance reads failed for every asset'))
    const { result } = renderHook(() => useBalanceSync(), { wrapper: wrapper(newClient()) })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(useWalletStore.getState().balances.POL.balance).toBe('5.0')
  })
})
