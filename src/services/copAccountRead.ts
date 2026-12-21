// Shared versioned projection for the virtual branch and CTG Wallet.
// It is not an atomic ledger snapshot, authorization or a spend decision.
export const COP_ACCOUNT_READ_VERSION = 'ctg-cop-account-read-v1' as const;
export const COP_RECENT_POSTED_LIMIT = 5;
type CopPostedItem = { id: string; direction: 'credit' | 'debit'; amountCents: number; occurredAt: string };
export type CopAccountRead = {
  version: typeof COP_ACCOUNT_READ_VERSION;
  ownerId: string;
  asOf: string;
  authority: 'ctg_ledger_v2';
  currency: 'COP';
  availableCents: number;
  reserved: { state: 'not_enabled' };
  recentPosted: CopPostedItem[];
};
type CopAccountExpected = { ownerId: string; asOf: string; availableCents: number };
const copRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const exactCopKeys = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
const copDate = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v));
const copPositive = (v: unknown): v is number => typeof v === 'number' && v >= 0 && Number.isSafeInteger(v) && v > 0;
const comparePosted = (a: CopPostedItem, b: CopPostedItem) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || (a.id === b.id ? 0 : a.id < b.id ? 1 : -1);

export function parseCopAccountRead(value: unknown, expected: CopAccountExpected): CopAccountRead | null {
  if (!expected.ownerId || !copDate(expected.asOf) || typeof expected.availableCents !== 'number' || (!Number.isSafeInteger(expected.availableCents) || expected.availableCents < 0) ||
      !copRecord(value) || !exactCopKeys(value, ['version','ownerId','asOf','authority','currency','availableCents','reserved','recentPosted']) ||
      value.version !== COP_ACCOUNT_READ_VERSION || value.ownerId !== expected.ownerId || value.asOf !== expected.asOf ||
      value.authority !== 'ctg_ledger_v2' || value.currency !== 'COP' || value.availableCents !== expected.availableCents ||
      !copRecord(value.reserved) || !exactCopKeys(value.reserved, ['state']) || value.reserved.state !== 'not_enabled' ||
      !Array.isArray(value.recentPosted) || value.recentPosted.length > COP_RECENT_POSTED_LIMIT) return null;
  const items: CopPostedItem[] = [];
  const seen = new Set<string>();
  for (const item of value.recentPosted) {
    if (!copRecord(item) || !exactCopKeys(item, ['id','direction','amountCents','occurredAt']) ||
        typeof item.id !== 'string' || !item.id || seen.has(item.id) || (item.direction !== 'credit' && item.direction !== 'debit') ||
        !copPositive(item.amountCents) || !copDate(item.occurredAt)) return null;
    seen.add(item.id);
    items.push({ id: item.id, direction: item.direction, amountCents: item.amountCents, occurredAt: item.occurredAt });
  }
  if (items.some((item, i) => i > 0 && comparePosted(items[i - 1], item) > 0)) return null;
  return { version: COP_ACCOUNT_READ_VERSION, ownerId: expected.ownerId, asOf: expected.asOf, authority: 'ctg_ledger_v2', currency: 'COP',
    availableCents: expected.availableCents, reserved: { state: 'not_enabled' }, recentPosted: items };
}

