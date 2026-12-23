/** The 99% output promise: a cautious yearly figure goes in the contract, and we pay for any real shortfall. */

export const PROMISE_SHARE = 0.99;
/** Our stated figure as a share of an average year, to allow for poor weather and panel ageing. An assumption. */
export const CAUTIOUS_SHARE = 0.925;
/** Rupees credited per missing unit. An assumption, not yet agreed. */
export const SHORTFALL_RATE = 8;

export function promisedUnitsPerYear(systemKw: number, unitsPerKwMonth = 120): number {
  return Math.round((systemKw * unitsPerKwMonth * 12 * CAUTIOUS_SHARE) / 50) * 50;
}

/** Rupees taken off the bill for a finished contract year. */
export function promiseCredit(promised: number, made: number, rate = SHORTFALL_RATE): number {
  return Math.round(Math.max(0, promised * PROMISE_SHARE - made) * rate);
}
