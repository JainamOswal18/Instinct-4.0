import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate, istMidnight, promiseCredit, promisedUnitsPerYear, readDay, readDays, readLive, totals } from '../src/index.ts';

const site = { id: 'demo', systemKw: 3, monthlyUnits: 410 };
const noon = istMidnight('2027-01-20') + 12 * 3_600_000;

test('a year of output lands near the average and above the promise', () => {
  const { made, used } = totals(readDays(site, istMidnight('2026-01-01'), istMidnight('2027-01-01')));
  assert.ok(Math.abs(made / 4320 - 1) < 0.05, String(made));
  assert.ok(Math.abs(used / 4920 - 1) < 0.05, String(used));
  assert.equal(promisedUnitsPerYear(3), 4000);
  assert.equal(promiseCredit(4000, made), 0);
  assert.equal(promiseCredit(4000, 3600), 2880);
});

test('readings repeat exactly, and nights have no solar', () => {
  assert.deepEqual(readDay(site, '2027-01-20'), readDay(site, '2027-01-20'));
  assert.equal(readLive(site, noon + 10 * 3_600_000).solarKw, 0);
});

test('power always balances', () => {
  const now = readLive(site, noon);
  assert.ok(Math.abs(now.useKw - now.solarKw - now.gridKw) < 1e-9);
  assert.ok(now.gridKw < 0);
});

test('a battery never empties into the grid or fills from it', () => {
  for (const capacityKwh of [5, 10]) for (const month of ['01', '05', '07', '10']) {
    const home = { ...site, id: `b${capacityKwh}`, battery: { capacityKwh, reserve: 0.3, maxPowerKw: 2.5, efficiency: 0.9 } };
    for (let m = 0; m < 1440; m++) {
      const now = readLive(home, istMidnight(`2027-${month}-20`) + m * 60_000);
      const spare = now.solarKw - now.useKw;
      assert.ok(now.gridKw >= -Math.max(0, spare) - 1e-9 && now.gridKw <= Math.max(0, -spare) + 1e-9, `${month} ${m} ${now.gridKw}`);
    }
  }
});

test('a fault cuts output only while it lasts', () => {
  const fault = [{ kind: 'inverter_off' as const, startsAt: noon, endsAt: noon + 7_200_000 }];
  assert.equal(readLive(site, noon + 60_000, fault).solarKw, 0);
  assert.ok(readLive(site, noon + 60_000, fault).expectedSolarKw > 1);
  assert.ok(readLive(site, noon - 60_000, fault).solarKw > 1);
  assert.ok(readLive(site, noon + 7_260_000, fault).solarKw > 1);
});

test('the estimate matches the approved sample prices', () => {
  const plain = estimate({ monthlyUnits: 410, lockInMonths: 60 });
  assert.equal(plain?.systemKw, 3);
  assert.equal(plain?.fee, 4053);
  assert.equal(plain?.saving, 1269);
  assert.equal(estimate({ monthlyUnits: 410, lockInMonths: 60, batteryKwh: 5 })?.fee, 5882);
  assert.equal(estimate({ monthlyUnits: 60, lockInMonths: 60 }), null);
});
