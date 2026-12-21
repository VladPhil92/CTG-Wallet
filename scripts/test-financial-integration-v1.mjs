import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFinancialIntegration, FINANCIAL_INTEGRATION_VERSION } from '../src/services/financialIntegration.ts';
const owner = 'authenticated-owner';
const value = { version: FINANCIAL_INTEGRATION_VERSION, ownerId: owner, mode: 'read_only',
  privateFinancing: { state: 'ready', investedCents: 600000000, outstandingCents: 500000000,
    principalReturnedCents: 100000000, interestPaidCents: 18000000, interestRemainingCents: 20000000 },
  cards: { state: 'waitlist', joined: true },
  operations: { cardIssuance: false, cardPayments: false, copTransfers: false, walletFundedMutuo: false, mutuoWalletPayouts: false },
};
const clone = () => structuredClone(value);
assert.deepEqual(parseFinancialIntegration(value, owner), value);
assert.equal('availableBalanceCents' in parseFinancialIntegration(value, owner), false);
assert.equal(parseFinancialIntegration(value, 'other-owner'), null);
assert.equal(parseFinancialIntegration(undefined, owner), null);
assert.equal(parseFinancialIntegration({ ...value, version: 'future' }, owner), null);
const zero = clone();
for (const name of Object.keys(zero.privateFinancing).filter(k => k !== 'state')) zero.privateFinancing[name] = 0;
assert.deepEqual(parseFinancialIntegration(zero, owner), zero);
const unavailable = { ...clone(), privateFinancing: { state: 'unavailable' }, cards: { state: 'unavailable' } };
assert.deepEqual(parseFinancialIntegration(unavailable, owner), unavailable);
for (const name of Object.keys(value.operations)) {
  const altered = clone(); altered.operations[name] = true;
  assert.equal(parseFinancialIntegration(altered, owner), null, name + ' must stay disabled');
}
for (const bad of [-1, 1.2, Number.MAX_SAFE_INTEGER + 1, '1', null]) {
  const altered = clone(); altered.privateFinancing.interestPaidCents = bad;
  assert.equal(parseFinancialIntegration(altered, owner), null);
}
const mismatch = clone(); mismatch.privateFinancing.outstandingCents++;
assert.equal(parseFinancialIntegration(mismatch, owner), null);
assert.equal(parseFinancialIntegration({ ...value, cards: { state: 'waitlist', joined: 'true' } }, owner), null);
assert.equal(parseFinancialIntegration({ ...value, privateFinancing: { state: 'unavailable', outstandingCents: 100 } }, owner), null);
assert.equal(parseFinancialIntegration({ ...value, operations: { ...value.operations, unapprovedRail: true } }, owner), null);
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const parser = read('src/services/canonicalWalletOverview.ts');
const ui = read('src/screens/FiatAccountsScreen.tsx');
assert.ok(parser.includes('parseFinancialIntegration(root.financialIntegration, ownerId)') && parser.includes('moneyMovement: false'));
assert.ok(ui.includes('overview.balance.availableBalanceCents') && ui.includes('financing.outstandingCents'));
assert.ok(ui.includes('no aumentan el saldo disponible sin conciliación'));
assert.ok(!ui.includes('financialIntegration.operations') && !ui.includes('financialIntegration.availableBalanceCents'));
console.log('CTG Financial Integration V1 consumer + read surface: PASS');
