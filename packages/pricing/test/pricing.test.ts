import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_POLICY, PricingError, exitFee, equipmentCost, quote, redeployValue, sizeSolar, MSEDCL_HOME_2026 as T, gridSaving, homeBill, unitsFromBill, BATTERY_OPTIONS } from '../src/index.ts';
import type { QuoteInput } from '../src/index.ts';

const home: QuoteInput = {
  items: [
    { sku: 'PV', label: 'Solar panels', quantity: 3, unitCost: 28_000 },
    { sku: 'INV', label: 'Inverter', quantity: 1, unitCost: 32_000 },
    { sku: 'BOS', label: 'Structure, wiring and labour', quantity: 1, unitCost: 49_000 },
  ],
  subsidy: 0,
  lockInMonths: 60,
  gridCostAvoided: 5_322,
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
  const q = at(24);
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
  assert.equal(redeployValue([{ sku: 'X', label: 'Small', quantity: 1, unitCost: 10_000 }], 120), 0);
});

test('the subsidised share is not counted as resale value', () => {
  const full = at(60, { subsidy: 0 }).redeployValueAtEnd;
  assert.equal(at(60, { subsidy: 78_000 }).redeployValueAtEnd, Math.round(full * (87_000 / 165_000)));
});

test('works with a zero finance rate', () => {
  assert.ok(Number.isFinite(quote(home, { ...DEFAULT_POLICY, annualFinanceRate: 0 }).monthlyFee));
});

test('rejects bad input', () => {
  assert.throws(() => at(12), PricingError);
  assert.throws(() => at(60.5), PricingError);
  assert.throws(() => at(60, { subsidy: 999_999 }), PricingError);
  assert.throws(() => at(60, { gridCostAvoided: NaN }), PricingError);
  assert.throws(() => equipmentCost([]), PricingError);
  assert.throws(() => sizeSolar(-1, 5), PricingError);
});

test('bills match the published worked examples', () => {
  assert.equal(homeBill(200, T), 2234);
  assert.equal(homeBill(300, T), 3673);
  assert.equal(homeBill(500, T), 7531);
  assert.equal(homeBill(0, T), 151, 'fixed charge and duty still apply');
});

test('a bill converts back to units', () => {
  for (const units of [40, 100, 250, 410, 900]) assert.equal(unitsFromBill(homeBill(units, T), T), units);
});

test('solar removes the dearest units first', () => {
  assert.equal(gridSaving(410, 360, T), 5322);
  assert.ok(gridSaving(410, 100, T) / 100 > gridSaving(200, 100, T) / 100);
  assert.equal(gridSaving(100, 500, T), homeBill(100, T) - homeBill(0, T), 'cannot save more than the bill');
});

test('government support is refused below five years', () => {
  assert.throws(() => at(48, { subsidy: 78_000 }), PricingError);
  assert.ok(at(60, { subsidy: 78_000 }).monthlyFee < at(60).monthlyFee);
});

test('a battery adds to the fee, and more for the larger one', () => {
  const [none, five, ten] = [[], [BATTERY_OPTIONS[0]], [BATTERY_OPTIONS[1]]].map((b) => at(60, { items: [...home.items, ...b] }).monthlyFee);
  assert.ok(none < five && five < ten);
});

test('faster ageing lowers take-back value and raises the fee', () => {
  const battery = BATTERY_OPTIONS[0];
  const slow = { ...battery, usefulLifeYears: 15 };
  assert.ok(at(60, { items: [battery] }).monthlyFee > at(60, { items: [slow] }).monthlyFee);
});
