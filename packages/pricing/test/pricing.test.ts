import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_POLICY, PricingError, exitFee, equipmentCost, quote, redeployValue, sizeSolar } from '../src/index.ts';
import type { QuoteInput } from '../src/index.ts';

const home: QuoteInput = {
  items: [
    { sku: 'PV', label: 'Solar panels', quantity: 3, unitCost: 28_000 },
    { sku: 'INV', label: 'Inverter', quantity: 1, unitCost: 32_000 },
    { sku: 'BOS', label: 'Structure, wiring and labour', quantity: 1, unitCost: 49_000 },
  ],
  subsidy: 78_000,
  lockInMonths: 60,
  unitsReplaced: 360,
  gridTariff: 11,
};
const at = (lockInMonths: number, extra: Partial<QuoteInput> = {}) => quote({ ...home, lockInMonths, ...extra });

test('solar never generates more than the home uses, unlike the old formula', () => {
  for (const units of [90, 300, 360, 500, 1000]) assert.ok(sizeSolar(units, 50) * 120 <= units);
  assert.equal(sizeSolar(500, 50), 4);
  assert.equal(sizeSolar(500, 2.7), 2.5, 'roof space is the limit');
  assert.equal(sizeSolar(30, 10), 0, 'too little usage to suit solar');
});

test('a longer lock-in always lowers the monthly fee', () => {
  const fees = [24, 36, 48, 60, 72, 84, 96, 120].map((m) => at(m).monthlyFee);
  for (let i = 1; i < fees.length; i++) assert.ok(fees[i] < fees[i - 1], fees.join(' > '));
});

test('the fee recovers cost, margin, finance and upkeep month by month', () => {
  for (const months of [24, 60, 120]) {
    const q = at(months);
    const r = DEFAULT_POLICY.annualFinanceRate / 12;
    const upkeep = (q.equipmentCost * DEFAULT_POLICY.annualUpkeepRate) / 12 + DEFAULT_POLICY.monthlyServiceCost;
    let balance = q.netCost * (1 + DEFAULT_POLICY.marginRate);
    for (let m = 0; m < months; m++) balance = balance * (1 + r) - (q.baseFee - upkeep);
    const shortfall = balance - q.redeployValueAtEnd;
    assert.ok(shortfall <= 1 && shortfall > -250, `${months} months leaves ${shortfall}`);
  }
});

test('says so when the customer would pay more than today', () => {
  const q = at(24, { subsidy: 0, gridTariff: 6 });
  assert.equal(q.customerSaves, false);
  assert.ok(q.monthlySaving < 0);
});

test('exit fee falls to zero by the end of the lock-in', () => {
  const fees = [0, 12, 24, 36, 48, 59, 60, 70].map((m) => exitFee(home, m));
  for (let i = 1; i < fees.length; i++) assert.ok(fees[i] <= fees[i - 1], fees.join(', '));
  assert.ok(fees[0] > 0);
  assert.equal(fees[6], 0);
  assert.equal(fees[7], 0);
});

test('take-back value is never negative', () => {
  assert.equal(redeployValue(10_000, 120), 0);
});

test('the subsidised share is not counted as resale value', () => {
  const full = at(60, { subsidy: 0 }).redeployValueAtEnd;
  assert.equal(at(60).redeployValueAtEnd, Math.round(full * (87_000 / 165_000)));
});

test('works with a zero finance rate', () => {
  assert.ok(Number.isFinite(quote(home, { ...DEFAULT_POLICY, annualFinanceRate: 0 }).monthlyFee));
});

test('rejects bad input', () => {
  assert.throws(() => at(12), PricingError);
  assert.throws(() => at(60.5), PricingError);
  assert.throws(() => at(60, { subsidy: 999_999 }), PricingError);
  assert.throws(() => at(60, { gridTariff: NaN }), PricingError);
  assert.throws(() => equipmentCost([]), PricingError);
  assert.throws(() => sizeSolar(-1, 5), PricingError);
});
