import { describe, expect, it } from 'vitest'

import {
  WALLET_INTENT_CONTRACT_VERSION,
  WalletIntentContractError,
  assertWalletIntentTransition,
  canTransitionWalletIntent,
  parseCanonicalWalletIntent,
  validateCanonicalWalletIntent,
  type CanonicalWalletIntent,
} from '../walletIntentContract'

const baseIntent: CanonicalWalletIntent = {
  version: WALLET_INTENT_CONTRACT_VERSION,
  id: '3ff3bba5-c51d-4bcf-9500-36be07e30ef8',
  canonicalUserId: '6ce623fc-fb88-4f46-bb93-5306509c1eb1',
  idempotencyKey: 'wallet-send-20260830-000001',
  kind: 'crypto_send',
  status: 'created',
  rail: 'polygon',
  chainId: 137,
  assetSymbol: 'CTG',
  amountBaseUnits: '25000000000000000000',
  amountCents: null,
  destinationAddress: '0x1111111111111111111111111111111111111111',
  txHash: null,
  externalReference: null,
  replacedByReference: null,
  createdAt: '2026-08-30T13:00:00.000Z',
  updatedAt: '2026-08-30T13:00:00.000Z',
  settledAt: null,
}

function expectCode(fn: () => unknown, code: string) {
  try {
    fn()
    throw new Error(`expected ${code}`)
  } catch (error) {
    expect(error).toBeInstanceOf(WalletIntentContractError)
    expect((error as WalletIntentContractError).code).toBe(code)
  }
}

describe('canonical wallet intent contract', () => {
  it('accepts a created canonical crypto intent without granting money authority', () => {
    expect(validateCanonicalWalletIntent(baseIntent)).toEqual(baseIntent)
  })

  it('parses an untrusted created intent response before client use', () => {
    expect(parseCanonicalWalletIntent({ ...baseIntent })).toEqual(baseIntent)
    expectCode(
      () => parseCanonicalWalletIntent({ ...baseIntent, status: 'broadcasting' }),
      'INTENT_STATUS_INVALID',
    )
  })

  it('requires canonical CTG identity and bounded idempotency', () => {
    expectCode(
      () => validateCanonicalWalletIntent({ ...baseIntent, canonicalUserId: 'privy:legacy-user' }),
      'INTENT_CANONICAL_USER_INVALID',
    )
    expectCode(
      () => validateCanonicalWalletIntent({ ...baseIntent, idempotencyKey: 'short' }),
      'INTENT_IDEMPOTENCY_KEY_INVALID',
    )
    expectCode(
      () => validateCanonicalWalletIntent({ ...baseIntent, idempotencyKey: 'x'.repeat(129) }),
      'INTENT_IDEMPOTENCY_KEY_INVALID',
    )
  })

  it('requires positive base-unit amounts and a valid crypto destination', () => {
    expectCode(
      () => validateCanonicalWalletIntent({ ...baseIntent, amountBaseUnits: '0' }),
      'INTENT_BASE_UNITS_INVALID',
    )
    expectCode(
      () => validateCanonicalWalletIntent({ ...baseIntent, destinationAddress: '0x1234' }),
      'INTENT_DESTINATION_INVALID',
    )
    expectCode(
      () => validateCanonicalWalletIntent({ ...baseIntent, destinationAddress: null }),
      'INTENT_CRYPTO_SEND_SHAPE_INVALID',
    )
  })

  it('requires an authoritative external reference after submission reaches the external system', () => {
    expectCode(
      () => validateCanonicalWalletIntent({ ...baseIntent, status: 'pending_external' }),
      'INTENT_EXTERNAL_REFERENCE_REQUIRED',
    )

    const withHash: CanonicalWalletIntent = {
      ...baseIntent,
      status: 'pending_external',
      txHash: `0x${'a'.repeat(64)}`,
    }
    expect(validateCanonicalWalletIntent(withHash).txHash).toBe(withHash.txHash)
  })

  it('requires settlement evidence before declaring an intent reconciled', () => {
    const reconciled: CanonicalWalletIntent = {
      ...baseIntent,
      status: 'reconciled',
      externalReference: 'BANK-REF-001',
    }
    expectCode(
      () => validateCanonicalWalletIntent(reconciled),
      'INTENT_SETTLED_AT_REQUIRED',
    )

    expect(validateCanonicalWalletIntent({
      ...reconciled,
      settledAt: '2026-08-30T13:10:00.000Z',
    }).status).toBe('reconciled')
  })

  it('validates finite-state lifecycle transitions', () => {
    expect(canTransitionWalletIntent('created', 'authorized')).toBe(true)
    expect(canTransitionWalletIntent('authorized', 'submitted')).toBe(true)
    expect(canTransitionWalletIntent('pending_external', 'confirmed_external')).toBe(true)
    expect(canTransitionWalletIntent('confirmed_external', 'reconciled')).toBe(true)
    expect(canTransitionWalletIntent('reconciled', 'created')).toBe(false)

    expectCode(
      () => assertWalletIntentTransition('created', 'reconciled'),
      'INTENT_STATUS_TRANSITION_INVALID',
    )
    expectCode(
      () => assertWalletIntentTransition('failed', 'submitted'),
      'INTENT_STATUS_TRANSITION_INVALID',
    )
  })

  it('requires a replacement reference for replaced transactions', () => {
    expectCode(
      () => validateCanonicalWalletIntent({
        ...baseIntent,
        status: 'replaced',
        txHash: `0x${'b'.repeat(64)}`,
      }),
      'INTENT_REPLACEMENT_REFERENCE_REQUIRED',
    )
  })
})
