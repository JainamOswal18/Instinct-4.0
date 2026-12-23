import test from 'node:test';
import assert from 'node:assert/strict';
import { settleMonth, simulateDay } from '../src/index.ts';

const solar = [0, 0, 0, 0, 0, 0, 0.05, 0.25, 0.7, 1.15, 1.55, 1.8, 1.85, 1.75, 1.4, 0.95, 0.45, 0.1, 0, 0, 0, 0, 0, 0];
const use = [0.3, 0.3, 0.25, 0.25, 0.3, 0.45, 0.7, 0.8, 0.6, 0.45, 0.4, 0.4, 0.45, 0.5, 0.5, 0.45, 0.5, 0.6, 0.8, 1.1, 1.2, 1.1, 0.8, 0.5];
const battery = { capacityKwh: 5, reserve: 0.3, maxPowerKw: 2.5, efficiency: 0.9 };
const total = (v: number[]) => v.reduce((a, b) => a + b, 0);

test('leftover units in a month go to the company', () => {
  assert.deepEqual(settleMonth(800, 600), { covered: 600, fromGrid: 0, company: 200 });
  assert.deepEqual(settleMonth(360, 410), { covered: 360, fromGrid: 50, company: 0 });
});

test('months never offset each other', () => {
  const months = [settleMonth(800, 600), settleMonth(600, 800)];
  assert.equal(total(months.map((m) => m.company)), 200);
  assert.equal(total(months.map((m) => m.fromGrid)), 200);
});

test('a battery cuts both evening import and midday export', () => {
  const without = simulateDay(solar, use);
  const withIt = simulateDay(solar, use, battery);
  assert.ok(withIt.eveningImport < without.eveningImport);
  assert.ok(withIt.totalExport < without.totalExport);
});

test('no energy appears from nowhere', () => {
  assert.ok(Math.abs(simulateDay(solar, use).losses) < 1e-9);
  const { losses } = simulateDay(solar, use, battery);
  assert.ok(losses > 0 && losses < 1, String(losses));
});

test('a fully reserved battery does nothing day to day', () => {
  assert.deepEqual(simulateDay(solar, use, { ...battery, reserve: 1 }).gridImport, simulateDay(solar, use).gridImport);
});

test('rejects bad input', () => {
  assert.throws(() => settleMonth(-1, 5), RangeError);
  assert.throws(() => simulateDay([1], use), RangeError);
  assert.throws(() => simulateDay(solar, use, { ...battery, reserve: 1.2 }), RangeError);
});
