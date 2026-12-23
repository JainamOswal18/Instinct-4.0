/** Household electricity bill, slab by slab. Rates are rupees per unit. */
export interface Tariff {
  name: string;
  /** Upper limit of each slab in units a month; the last one is Infinity. */
  slabs: { upTo: number; rate: number }[];
  /** Wheeling, charged on every unit. */
  wheeling: number;
  fixed: number;
  /** Electricity duty on energy, wheeling and fixed charges. */
  dutyRate: number;
}

/**
 * MSEDCL residential, single phase, from 1 April 2026 (MERC Case 75 of 2025).
 * Taken from two tariff sites that agree; not yet checked against the MERC order.
 * Leaves out the monthly fuel adjustment, so real bills run slightly higher.
 */
export const MSEDCL_HOME_2026: Tariff = {
  name: 'MSEDCL residential 2026-27',
  slabs: [
    { upTo: 100, rate: 3.96 },
    { upTo: 300, rate: 10.8 },
    { upTo: 500, rate: 15.03 },
    { upTo: Infinity, rate: 17.53 },
  ],
  wheeling: 1.6,
  fixed: 130,
  dutyRate: 0.16,
};

export function homeBill(units: number, tariff: Tariff): number {
  if (!Number.isFinite(units) || units < 0) throw new RangeError('units must be zero or more');
  let energy = 0;
  let from = 0;
  for (const { upTo, rate } of tariff.slabs) {
    energy += Math.max(0, Math.min(units, upTo) - from) * rate;
    from = upTo;
  }
  return Math.round((energy + units * tariff.wheeling + tariff.fixed) * (1 + tariff.dutyRate));
}

/** Units a month that would produce this bill, to the nearest unit. */
export function unitsFromBill(bill: number, tariff: Tariff): number {
  if (!Number.isFinite(bill) || bill < 0) throw new RangeError('bill must be zero or more');
  let low = 0;
  let high = 100_000;
  while (high - low > 0.01) {
    const mid = (low + high) / 2;
    if (homeBill(mid, tariff) < bill) low = mid;
    else high = mid;
  }
  return Math.round(high);
}

/**
 * What the home stops paying the DISCOM. Solar removes the dearest units first.
 * Assumes daytime export is netted against evening use within the month.
 */
export function gridSaving(units: number, unitsReplaced: number, tariff: Tariff): number {
  return homeBill(units, tariff) - homeBill(Math.max(0, units - unitsReplaced), tariff);
}
