import { describe, expect, it } from 'vitest'
import { FINANCIAL_INTEGRATION_VERSION, parseFinancialIntegration } from '../financialIntegration'

const OWNER = '123e4567-e89b-42d3-a456-426614174000'
const OPERATIONS = {
  cardIssuance: false, cardPayments: false, copTransfers: false, walletFundedMutuo: false, mutuoWalletPayouts: false,
}
const READY = {
  state: 'ready', investedCents: 1_000_000, outstandingCents: 700_000,
  principalReturnedCents: 300_000, interestPaidCents: 90_000, interestRemainingCents: 30_000,
}

function payload(overrides: Record<string, unknown> = {}) {
  return {
    version: FINANCIAL_INTEGRATION_VERSION, ownerId: OWNER, mode: 'read_only',
    privateFinancing: { ...READY }, cards: { state: 'waitlist', joined: true }, operations: { ...OPERATIONS },
    ...overrides,
  }
}

describe('parseFinancialIntegration', () => {
  it('accepts a coherent read-only payload and returns only the known fields', () => {
    const parsed = parseFinancialIntegration({ ...payload(), unexpected: 'ignored' }, OWNER)

    expect(parsed).toEqual({
      version: FINANCIAL_INTEGRATION_VERSION, ownerId: OWNER, mode: 'read_only',
      privateFinancing: READY, cards: { state: 'waitlist', joined: true }, operations: OPERATIONS,
    })
    expect(parsed).not.toHaveProperty('unexpected')
  })

  it('accepts the unavailable states for financing and cards', () => {
    const parsed = parseFinancialIntegration(
      payload({ privateFinancing: { state: 'unavailable' }, cards: { state: 'unavailable' } }), OWNER)

    expect(parsed?.privateFinancing).toEqual({ state: 'unavailable' })
    expect(parsed?.cards).toEqual({ state: 'unavailable' })
  })

  it('keeps the waitlist flag exactly as reported', () => {
    expect(parseFinancialIntegration(payload({ cards: { state: 'waitlist', joined: false } }), OWNER)?.cards)
      .toEqual({ state: 'waitlist', joined: false })
  })

  it('never returns data that belongs to another owner', () => {
    expect(parseFinancialIntegration(payload({ ownerId: '00000000-0000-4000-8000-000000000001' }), OWNER)).toBeNull()
    expect(parseFinancialIntegration(payload(), '')).toBeNull()
  })

  it.each([
    ['not an object', 'nope'], ['null', null], ['an array', []],
  ])('rejects a payload that is %s', (_label, value) => {
    expect(parseFinancialIntegration(value, OWNER)).toBeNull()
  })

  it.each([
    ['another version', { version: 'ctg-financial-integration-v2' }],
    ['a mode that is not read_only', { mode: 'read_write' }],
    ['a missing financing section', { privateFinancing: undefined }],
    ['a missing cards section', { cards: undefined }],
    ['a missing operations section', { operations: undefined }],
    ['an array as the cards section', { cards: [] }],
  ])('rejects %s', (_label, overrides) => {
    expect(parseFinancialIntegration(payload(overrides), OWNER)).toBeNull()
  })

  describe('private financing', () => {
    it('rejects an unavailable state that carries extra data', () => {
      expect(parseFinancialIntegration(
        payload({ privateFinancing: { state: 'unavailable', investedCents: 1 } }), OWNER)).toBeNull()
    })

    it('rejects an unknown state', () => {
      expect(parseFinancialIntegration(payload({ privateFinancing: { ...READY, state: 'pending' } }), OWNER)).toBeNull()
    })

    it.each([
      ['a negative amount', { interestPaidCents: -1 }],
      ['a fractional amount', { interestPaidCents: 10.5 }],
      ['NaN', { interestRemainingCents: Number.NaN }],
      ['an amount above the safe integer range', { interestPaidCents: Number.MAX_SAFE_INTEGER + 1 }],
      ['an amount sent as text', { investedCents: '1000000' }],
      ['a missing amount', { interestRemainingCents: undefined }],
    ])('rejects %s', (_label, overrides) => {
      expect(parseFinancialIntegration(payload({ privateFinancing: { ...READY, ...overrides } }), OWNER)).toBeNull()
    })

    it('rejects outstanding capital that does not equal invested minus returned', () => {
      // 700k + 1 cent: the screen would show capital that does not reconcile.
      expect(parseFinancialIntegration(
        payload({ privateFinancing: { ...READY, outstandingCents: 700_001 } }), OWNER)).toBeNull()
    })

    it('accepts fully repaid capital and an untouched position', () => {
      expect(parseFinancialIntegration(payload({ privateFinancing: {
        ...READY, outstandingCents: 0, principalReturnedCents: 1_000_000 } }), OWNER)?.privateFinancing)
        .toMatchObject({ outstandingCents: 0 })
      expect(parseFinancialIntegration(payload({ privateFinancing: {
        ...READY, outstandingCents: 1_000_000, principalReturnedCents: 0 } }), OWNER)?.privateFinancing)
        .toMatchObject({ outstandingCents: 1_000_000 })
    })

    it('rejects more capital returned than invested', () => {
      expect(parseFinancialIntegration(payload({ privateFinancing: {
        ...READY, principalReturnedCents: 1_200_000, outstandingCents: -200_000 } }), OWNER)).toBeNull()
    })
  })

  describe('cards', () => {
    it.each([
      ['an unavailable state with extra data', { state: 'unavailable', joined: true }],
      ['a waitlist without the flag', { state: 'waitlist' }],
      ['a waitlist flag that is not boolean', { state: 'waitlist', joined: 'yes' }],
      ['an unknown state', { state: 'issued' }],
    ])('rejects %s', (_label, cards) => {
      expect(parseFinancialIntegration(payload({ cards }), OWNER)).toBeNull()
    })
  })

  describe('operations stay disabled (fails closed)', () => {
    it.each(Object.keys(OPERATIONS))('rejects the payload when %s is enabled', (operation) => {
      expect(parseFinancialIntegration(
        payload({ operations: { ...OPERATIONS, [operation]: true } }), OWNER)).toBeNull()
    })

    it.each([
      ['an extra operation', { ...OPERATIONS, cryptoWithdrawals: false }],
      ['a missing operation', { cardIssuance: false, cardPayments: false, copTransfers: false, walletFundedMutuo: false }],
      ['an operation that is not literally false', { ...OPERATIONS, cardPayments: 0 }],
    ])('rejects %s', (_label, operations) => {
      expect(parseFinancialIntegration(payload({ operations }), OWNER)).toBeNull()
    })
  })
})
