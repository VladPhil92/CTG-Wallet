import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('@/services/bitcoinService', () => ({
  fetchBtcBalance: vi.fn(),
}))

import { fetchBtcBalance } from '@/services/bitcoinService'
import { useBtcSync } from '../index'
import { useWalletStore } from '@/store/walletStore'

const ADDRESS = '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2'

const wrapper = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

describe('useBtcSync', () => {
  beforeEach(() => {
    vi.mocked(fetchBtcBalance).mockReset()
    useWalletStore.setState({ btcAddress: ADDRESS })
    useWalletStore.getState().setBalance('BTC', {
      symbol: 'BTC', balance: '0.50000000', price: 100_000, balanceUSD: 50_000, priceChange24h: 0,
    })
  })

  it('writes a balance that was read successfully', async () => {
    vi.mocked(fetchBtcBalance).mockResolvedValue('0.75000000')
    const { result } = renderHook(() => useBtcSync(), { wrapper: wrapper(newClient()) })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(useWalletStore.getState().balances.BTC.balance).toBe('0.75000000')
  })

  it('writes a genuine zero balance', async () => {
    vi.mocked(fetchBtcBalance).mockResolvedValue('0.00000000')
    const { result } = renderHook(() => useBtcSync(), { wrapper: wrapper(newClient()) })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(useWalletStore.getState().balances.BTC.balance).toBe('0.00000000')
  })

  it('keeps the last known balance when the explorer read fails', async () => {
    vi.mocked(fetchBtcBalance).mockRejectedValue(new Error('Blockstream HTTP 503'))
    const { result } = renderHook(() => useBtcSync(), { wrapper: wrapper(newClient()) })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(useWalletStore.getState().balances.BTC.balance).toBe('0.50000000')
  })

  it('does not read anything while no watch address is set', async () => {
    useWalletStore.setState({ btcAddress: null })
    const { result } = renderHook(() => useBtcSync(), { wrapper: wrapper(newClient()) })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchBtcBalance).not.toHaveBeenCalled()
  })
})
