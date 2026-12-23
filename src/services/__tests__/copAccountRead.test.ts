import { describe, expect, it } from 'vitest'
import { COP_ACCOUNT_READ_VERSION, COP_RECENT_POSTED_LIMIT, parseCopAccountRead } from '../copAccountRead'

const OWNER = '123e4567-e89b-42d3-a456-426614174000'
const AS_OF = '2026-12-22T12:00:00.000Z'
const EXPECTED = { ownerId: OWNER, asOf: AS_OF, availableCents: 250_000 }

const item = (id: string, occurredAt: string, extra: Record<string, unknown> = {}) => ({
  id, direction: 'credit', amountCents: 5_000, occurredAt, ...extra,
})

function payload(overrides: Record<string, unknown> = {}) {
  return {
    version: COP_ACCOUNT_READ_VERSION, ownerId: OWNER, asOf: AS_OF, authority: 'ctg_ledger_v2', currency: 'COP',
    availableCents: 250_000, reserved: { state: 'not_enabled' }, recentPosted: [], ...overrides,
  }
}

describe('parseCopAccountRead', () => {
  it('accepts an account with no recent movements', () => {
    expect(parseCopAccountRead(payload(), EXPECTED)).toEqual({
      version: COP_ACCOUNT_READ_VERSION, ownerId: OWNER, asOf: AS_OF, authority: 'ctg_ledger_v2', currency: 'COP',
      availableCents: 250_000, reserved: { state: 'not_enabled' }, recentPosted: [],
    })
  })

  it('keeps movements newest first, breaking ties by id', () => {
    const recentPosted = [
      item('c', '2026-12-22T11:00:00.000Z', { direction: 'debit' }),
      item('b', '2026-12-22T10:00:00.000Z'),
      item('a', '2026-12-22T10:00:00.000Z'),
    ]

    expect(parseCopAccountRead(payload({ recentPosted }), EXPECTED)?.recentPosted.map(i => i.id)).toEqual(['c', 'b', 'a'])
  })

  it('rejects movements that arrive out of order', () => {
    const recentPosted = [item('a', '2026-12-22T10:00:00.000Z'), item('b', '2026-12-22T11:00:00.000Z')]
    expect(parseCopAccountRead(payload({ recentPosted }), EXPECTED)).toBeNull()
  })

  it('rejects equal timestamps in the wrong id order', () => {
    const recentPosted = [item('a', '2026-12-22T10:00:00.000Z'), item('b', '2026-12-22T10:00:00.000Z')]
    expect(parseCopAccountRead(payload({ recentPosted }), EXPECTED)).toBeNull()
  })

  it('accepts exactly the limit of recent movements and rejects one more', () => {
    const make = (n: number) => Array.from({ length: n }, (_, i) =>
      item(`id-${String(99 - i).padStart(2, '0')}`, `2026-12-22T${String(20 - i).padStart(2, '0')}:00:00.000Z`))

    expect(parseCopAccountRead(payload({ recentPosted: make(COP_RECENT_POSTED_LIMIT) }), EXPECTED)).not.toBeNull()
    expect(parseCopAccountRead(payload({ recentPosted: make(COP_RECENT_POSTED_LIMIT + 1) }), EXPECTED)).toBeNull()
  })

  describe('it must describe the same account and moment the overview already vouched for', () => {
    it.each([
      ['another owner', { ownerId: '00000000-0000-4000-8000-000000000001' }],
      ['another snapshot time', { asOf: '2026-12-22T12:00:01.000Z' }],
      ['another available balance', { availableCents: 250_001 }],
    ])('rejects %s', (_label, overrides) => {
      expect(parseCopAccountRead(payload(overrides), EXPECTED)).toBeNull()
    })

    it.each([
      ['an empty owner', { ...EXPECTED, ownerId: '' }],
      ['an unparseable time', { ...EXPECTED, asOf: 'yesterday' }],
      ['a negative balance', { ...EXPECTED, availableCents: -1 }],
      ['a fractional balance', { ...EXPECTED, availableCents: 10.5 }],
      ['a balance that is not a number', { ...EXPECTED, availableCents: '250000' as unknown as number }],
    ])('rejects expectations with %s', (_label, expected) => {
      expect(parseCopAccountRead(payload(), expected)).toBeNull()
    })
  })

  describe('shape', () => {
    it.each([
      ['another version', { version: 'ctg-cop-account-read-v2' }],
      ['another authority', { authority: 'local' }],
      ['another currency', { currency: 'USD' }],
      ['reserved funds enabled', { reserved: { state: 'enabled' } }],
      ['reserved with extra data', { reserved: { state: 'not_enabled', cents: 1 } }],
      ['movements that are not a list', { recentPosted: 'none' }],
      ['an extra top-level field', { cryptoBalance: '1' }],
    ])('rejects %s', (_label, overrides) => {
      expect(parseCopAccountRead(payload(overrides), EXPECTED)).toBeNull()
    })

    it('rejects a payload missing a required field', () => {
      const { reserved: _reserved, ...rest } = payload()
      expect(parseCopAccountRead(rest, EXPECTED)).toBeNull()
    })

    it.each([['null', null], ['text', 'x'], ['an array', []]])('rejects a payload that is %s', (_label, value) => {
      expect(parseCopAccountRead(value, EXPECTED)).toBeNull()
    })
  })

  describe('movements', () => {
    const rejected = (movement: unknown) =>
      parseCopAccountRead(payload({ recentPosted: [movement] }), EXPECTED)

    it('rejects a duplicated id', () => {
      const recentPosted = [item('a', '2026-12-22T11:00:00.000Z'), item('a', '2026-12-22T10:00:00.000Z')]
      expect(parseCopAccountRead(payload({ recentPosted }), EXPECTED)).toBeNull()
    })

    it.each([
      ['an empty id', item('', '2026-12-22T10:00:00.000Z')],
      ['an unknown direction', item('a', '2026-12-22T10:00:00.000Z', { direction: 'transfer' })],
      ['a zero amount', item('a', '2026-12-22T10:00:00.000Z', { amountCents: 0 })],
      ['a negative amount', item('a', '2026-12-22T10:00:00.000Z', { amountCents: -5 })],
      ['a fractional amount', item('a', '2026-12-22T10:00:00.000Z', { amountCents: 1.5 })],
      ['an unparseable date', item('a', 'not-a-date')],
      ['an extra field', item('a', '2026-12-22T10:00:00.000Z', { counterparty: 'x' })],
      ['a non-object', 'movement'],
    ])('rejects %s', (_label, movement) => {
      expect(rejected(movement)).toBeNull()
    })
  })
})
