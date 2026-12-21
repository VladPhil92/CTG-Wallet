// Shared, read-only producer/consumer contract. Never a source of spendable COP.
export const FINANCIAL_INTEGRATION_VERSION = 'ctg-financial-integration-v1' as const;

export type PrivateFinancingSummary =
  | { state: 'unavailable' }
  | { state: 'ready'; investedCents: number; outstandingCents: number;
      principalReturnedCents: number; interestPaidCents: number; interestRemainingCents: number };
export type CardWaitlistSummary = { state: 'unavailable' } | { state: 'waitlist'; joined: boolean };
export type FinancialIntegration = {
  version: typeof FINANCIAL_INTEGRATION_VERSION;
  ownerId: string;
  mode: 'read_only';
  privateFinancing: PrivateFinancingSummary;
  cards: CardWaitlistSummary;
  operations: {
    cardIssuance: false; cardPayments: false; copTransfers: false;
    walletFundedMutuo: false; mutuoWalletPayouts: false;
  };
};

const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const cents = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

export function parseFinancialIntegration(value: unknown, ownerId: string): FinancialIntegration | null {
  if (!ownerId || !record(value) || value.version !== FINANCIAL_INTEGRATION_VERSION ||
      value.ownerId !== ownerId || value.mode !== 'read_only' ||
      !record(value.privateFinancing) || !record(value.cards) || !record(value.operations)) return null;
  const p = value.privateFinancing;
  let privateFinancing: PrivateFinancingSummary;
  if (p.state === 'unavailable') {
    if (Object.keys(p).length !== 1) return null;
    privateFinancing = { state: 'unavailable' };
  } else if (p.state === 'ready' && cents(p.investedCents) && cents(p.outstandingCents) &&
      cents(p.principalReturnedCents) && cents(p.interestPaidCents) && cents(p.interestRemainingCents) &&
      p.outstandingCents === p.investedCents - p.principalReturnedCents) {
    privateFinancing = { state: 'ready', investedCents: p.investedCents, outstandingCents: p.outstandingCents,
      principalReturnedCents: p.principalReturnedCents, interestPaidCents: p.interestPaidCents,
      interestRemainingCents: p.interestRemainingCents };
  } else return null;
  const c = value.cards;
  let cards: CardWaitlistSummary;
  if (c.state === 'unavailable' && Object.keys(c).length === 1) cards = { state: 'unavailable' };
  else if (c.state === 'waitlist' && typeof c.joined === 'boolean') cards = { state: 'waitlist', joined: c.joined };
  else return null;
  const o = value.operations;
  if (Object.keys(o).length !== 5 || o.cardIssuance !== false || o.cardPayments !== false ||
      o.copTransfers !== false || o.walletFundedMutuo !== false || o.mutuoWalletPayouts !== false) return null;
  return {
    version: FINANCIAL_INTEGRATION_VERSION, ownerId, mode: 'read_only', privateFinancing, cards,
    operations: { cardIssuance: false, cardPayments: false, copTransfers: false, walletFundedMutuo: false, mutuoWalletPayouts: false },
  };
}
