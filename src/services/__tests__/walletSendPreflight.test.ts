import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrowserProvider, Interface, type Eip1193Provider } from 'ethers'

import { ASSETS } from '@/constants'
import {
  WalletSendPreflightError,
  buildWalletSendSimulationPlan,
  simulateCanonicalWalletSend,
} from '../walletSendPreflight'
import {
  WALLET_INTENT_CONTRACT_VERSION,
  type CanonicalWalletIntent,
} from '../walletIntentContract'

const canonicalWallet = '0x1111111111111111111111111111111111111111'
const destination = '0x2222222222222222222222222222222222222222'

function intent(overrides: Partial<CanonicalWalletIntent> = {}): CanonicalWalletIntent {
  return {
    version: WALLET_INTENT_CONTRACT_VERSION,
    id: '3ff3bba5-c51d-4bcf-9500-36be07e30ef8',
    canonicalUserId: '6ce623fc-fb88-4f46-bb93-5306509c1eb1',
    idempotencyKey: 'wallet-send-preflight-000001',
    kind: 'crypto_send',
    status: 'created',
    rail: 'polygon',
    chainId: 137,
    assetSymbol: 'USDC',
    amountBaseUnits: '1000000',
    amountCents: null,
    destinationAddress: destination,
    txHash: null,
    externalReference: null,
    replacedByReference: null,
    createdAt: '2026-08-30T13:00:00.000Z',
    updatedAt: '2026-08-30T13:00:00.000Z',
    settledAt: null,
    ...overrides,
  }
}

function expectPreflightCode(fn: () => unknown, code: string) {
  try {
    fn()
    throw new Error(`expected ${code}`)
  } catch (error) {
    expect(error).toBeInstanceOf(WalletSendPreflightError)
    expect((error as WalletSendPreflightError).code).toBe(code)
  }
}

describe('wallet send preflight plan', () => {
  it('builds the exact native POL transaction without a signer', () => {
    const plan = buildWalletSendSimulationPlan(
      intent({ assetSymbol: 'POL', amountBaseUnits: '250000000000000000' }),
      canonicalWallet,
      canonicalWallet,
    )

    expect(plan).toMatchObject({
      version: 'ctg-wallet-simulation-v1',
      chainId: 137,
      from: canonicalWallet,
      to: destination,
      assetSymbol: 'POL',
      amountBaseUnits: '250000000000000000',
      transaction: {
        to: destination,
        value: '250000000000000000',
        data: '0x',
      },
    })
  })

  it('encodes an exact USDC transfer against the canonical Polygon contract', () => {
    const plan = buildWalletSendSimulationPlan(intent(), canonicalWallet, canonicalWallet)

    expect(plan.transaction.to).toBe(ASSETS.USDC.contractAddress.toLowerCase())
    expect(plan.transaction.value).toBe('0')
    expect(plan.transaction.data.startsWith('0xa9059cbb')).toBe(true)
    expect(plan.transaction.data.toLowerCase()).toContain(destination.slice(2).toLowerCase().padStart(64, '0'))
    expect(plan.transaction.data.toLowerCase()).toContain(BigInt(1_000_000).toString(16).padStart(64, '0'))
  })

  it('fails closed when the active Privy wallet differs from the canonical wallet', () => {
    expect(() => buildWalletSendSimulationPlan(
      intent(),
      canonicalWallet,
      '0x3333333333333333333333333333333333333333',
    )).toThrow('The active Privy wallet does not match the canonical CTG wallet')
  })

  it('refuses to simulate an intent that is no longer in created state', () => {
    expectPreflightCode(
      () => buildWalletSendSimulationPlan(
        intent({ status: 'authorized' }),
        canonicalWallet,
        canonicalWallet,
      ),
      'PREFLIGHT_INTENT_NOT_SIMULATABLE',
    )
  })

  it('refuses unsupported assets even when the generic intent contract can represent them', () => {
    expectPreflightCode(
      () => buildWalletSendSimulationPlan(
        intent({ assetSymbol: 'WETH' }),
        canonicalWallet,
        canonicalWallet,
      ),
      'PREFLIGHT_ASSET_UNSUPPORTED',
    )
  })
})

/**
 * Read-only Polygon simulation. It must never obtain a signer or send a
 * transaction, must fail closed on every inconsistent RPC answer, and must
 * refuse when the wallet cannot cover the value plus the network fee.
 */
describe('wallet send simulation', () => {
  const ERC20 = new Interface(['function transfer(address to, uint256 amount) returns (bool)'])
  const TRUE = ERC20.encodeFunctionResult('transfer', [true])
  const FALSE = ERC20.encodeFunctionResult('transfer', [false])
  const GAS = 100_000n
  const FEE = 50_000_000_000n // 50 gwei
  const RESERVE = GAS * FEE

  type Rpc = {
    chainId?: bigint
    call?: string | Error
    gas?: bigint | Error
    balance?: bigint | Error
    block?: number | Error
    maxFeePerGas?: bigint | null
    gasPrice?: bigint | null
  }

  const provider = { request: vi.fn() } as unknown as Eip1193Provider

  function mockRpc(rpc: Rpc = {}) {
    const unwrap = <T,>(value: T | Error): Promise<T> =>
      value instanceof Error ? Promise.reject(value) : Promise.resolve(value)
    vi.spyOn(BrowserProvider.prototype, 'getNetwork').mockResolvedValue({ chainId: rpc.chainId ?? 137n } as never)
    const call = vi.spyOn(BrowserProvider.prototype, 'call').mockImplementation(() => unwrap(rpc.call ?? '0x'))
    const estimateGas = vi.spyOn(BrowserProvider.prototype, 'estimateGas').mockImplementation(() => unwrap(rpc.gas ?? GAS))
    vi.spyOn(BrowserProvider.prototype, 'getBalance').mockImplementation(() => unwrap(rpc.balance ?? 10n ** 20n))
    vi.spyOn(BrowserProvider.prototype, 'getBlockNumber').mockImplementation(() => unwrap(rpc.block ?? 70_000_000))
    vi.spyOn(BrowserProvider.prototype, 'getFeeData').mockResolvedValue({
      maxFeePerGas: rpc.maxFeePerGas === undefined ? FEE : rpc.maxFeePerGas,
      gasPrice: rpc.gasPrice === undefined ? null : rpc.gasPrice,
    } as never)
    const getSigner = vi.spyOn(BrowserProvider.prototype, 'getSigner')
    return { call, estimateGas, getSigner }
  }

  const polIntent = () => intent({ assetSymbol: 'POL', amountBaseUnits: '1000000000000000000' })
  const simulate = (target = intent()) =>
    simulateCanonicalWalletSend(provider, target, canonicalWallet, canonicalWallet)

  async function failureCode(promise: Promise<unknown>): Promise<string> {
    try {
      await promise
    } catch (error) {
      expect(error).toBeInstanceOf(WalletSendPreflightError)
      return (error as WalletSendPreflightError).code
    }
    throw new Error('expected the simulation to reject')
  }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('simulates the exact USDC transfer and returns digest-bound evidence', async () => {
    const { call, getSigner } = mockRpc({ call: TRUE })
    const result = await simulate()

    expect(result.evidence.assetSymbol).toBe('USDC')
    expect(result.evidence.estimatedGas).toBe(GAS.toString())
    expect(result.evidence.quotedMaxFeePerGas).toBe(FEE.toString())
    expect(result.evidence.requiredNativeReserve).toBe(RESERVE.toString())
    expect(result.evidence.blockNumber).toBe(70_000_000)
    expect(result.evidence.callResult).toBe(TRUE)
    expect(result.simulationDigestSha256).toMatch(/^[0-9a-f]{64}$/)
    // The token transfer is simulated, never sent.
    const simulated = call.mock.calls[0][0] as { to: string; value: bigint; data: string }
    expect(simulated.to).toBe(ASSETS.USDC.contractAddress.toLowerCase())
    expect(simulated.value).toBe(0n)
    expect(getSigner).not.toHaveBeenCalled()
  })

  it('reserves the transferred value plus the fee for native POL', async () => {
    mockRpc({ balance: 10n ** 18n + RESERVE })
    const result = await simulate(polIntent())
    expect(result.evidence.requiredNativeReserve).toBe((10n ** 18n + RESERVE).toString())
    expect(result.evidence.observedNativeBalance).toBe((10n ** 18n + RESERVE).toString())
  })

  it('produces a stable digest for identical RPC answers and a different one when evidence changes', async () => {
    mockRpc({ call: TRUE })
    const first = await simulate()
    const second = await simulate()
    expect(second.simulationDigestSha256).toBe(first.simulationDigestSha256)

    vi.restoreAllMocks()
    mockRpc({ call: TRUE, block: 70_000_001 })
    expect((await simulate()).simulationDigestSha256).not.toBe(first.simulationDigestSha256)
  })

  it('refuses when the wallet cannot cover the native value plus the fee (boundary)', async () => {
    mockRpc({ balance: 10n ** 18n + RESERVE - 1n })
    expect(await failureCode(simulate(polIntent()))).toBe('PREFLIGHT_NATIVE_BALANCE_INSUFFICIENT')
  })

  it('refuses a token transfer when the wallet cannot pay the network fee', async () => {
    mockRpc({ call: TRUE, balance: RESERVE - 1n })
    expect(await failureCode(simulate())).toBe('PREFLIGHT_NATIVE_BALANCE_INSUFFICIENT')
  })

  it('refuses a provider that is not on Polygon without simulating anything', async () => {
    const { call, estimateGas } = mockRpc({ chainId: 1n })
    expect(await failureCode(simulate())).toBe('PREFLIGHT_CHAIN_MISMATCH')
    expect(call).not.toHaveBeenCalled()
    expect(estimateGas).not.toHaveBeenCalled()
  })

  it('refuses a token call that returns false or undecodable data', async () => {
    mockRpc({ call: FALSE })
    expect(await failureCode(simulate())).toBe('PREFLIGHT_TOKEN_CALL_REJECTED')
    vi.restoreAllMocks()
    mockRpc({ call: '0x' })
    expect(await failureCode(simulate())).toBe('PREFLIGHT_TOKEN_CALL_REJECTED')
  })

  it.each([
    ['eth_call', { call: new Error('execution reverted') }],
    ['gas estimation', { gas: new Error('cannot estimate') }],
    ['balance lookup', { balance: new Error('rpc down') }],
    ['block number lookup', { block: new Error('rpc down') }],
  ])('maps a failing %s to a generic RPC failure', async (_label, rpc) => {
    mockRpc({ call: TRUE, ...rpc })
    expect(await failureCode(simulate())).toBe('PREFLIGHT_RPC_SIMULATION_FAILED')
  })

  it.each([
    ['zero gas', { gas: 0n }],
    ['a zero block number', { block: 0 }],
    ['a non-integer block number', { block: 1.5 }],
  ])('refuses %s as an invalid RPC response', async (_label, rpc) => {
    mockRpc({ call: TRUE, ...rpc })
    expect(await failureCode(simulate())).toBe('PREFLIGHT_RPC_RESPONSE_INVALID')
  })

  it('refuses a missing or zero fee quote, and falls back to the legacy gas price', async () => {
    mockRpc({ call: TRUE, maxFeePerGas: null, gasPrice: null })
    expect(await failureCode(simulate())).toBe('PREFLIGHT_FEE_QUOTE_INVALID')
    vi.restoreAllMocks()
    mockRpc({ call: TRUE, maxFeePerGas: 0n, gasPrice: 0n })
    expect(await failureCode(simulate())).toBe('PREFLIGHT_FEE_QUOTE_INVALID')
    vi.restoreAllMocks()
    mockRpc({ call: TRUE, maxFeePerGas: null, gasPrice: FEE })
    expect((await simulate()).evidence.quotedMaxFeePerGas).toBe(FEE.toString())
  })

  it('rejects a mismatched Privy wallet before touching the network', async () => {
    const { call, estimateGas } = mockRpc({ call: TRUE })
    const other = '0x3333333333333333333333333333333333333333'
    await expect(simulateCanonicalWalletSend(provider, intent(), canonicalWallet, other)).rejects.toThrow()
    expect(call).not.toHaveBeenCalled()
    expect(estimateGas).not.toHaveBeenCalled()
  })

  it('never simulates an intent that is not freshly created', async () => {
    const { call } = mockRpc({ call: TRUE })
    expect(await failureCode(simulate(intent({ status: 'authorized' })))).toBe('PREFLIGHT_INTENT_NOT_SIMULATABLE')
    expect(call).not.toHaveBeenCalled()
  })
})
