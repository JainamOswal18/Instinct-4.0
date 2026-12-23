/**
 * EaaS Nexus pricing engine.
 *
 * The company owns the equipment, so a subscription is priced like a lease:
 * what the customer pays during the lock-in, plus what the equipment is still
 * worth to us afterwards, has to cover equipment, upkeep, finance and margin.
 *
 * Pure functions only. Money is in rupees, rates are fractions (0.11 = 11%).
 */

export interface LineItem {
  sku: string;
  label: string;
  quantity: number;
  unitCost: number;
  /** Years until scrap value, where it differs from the policy (a battery ages faster than panels). */
  usefulLifeYears?: number;
}

export interface PricingPolicy {
  /** Annual cost of capital. */
  annualFinanceRate: number;
  /** Margin on net equipment cost. */
  marginRate: number;
  /** Yearly upkeep (cleaning, repairs, insurance) as a share of equipment cost. */
  annualUpkeepRate: number;
  /** Monitoring and support per customer per month. */
  monthlyServiceCost: number;
  /** Years over which equipment falls to its scrap value. */
  usefulLifeYears: number;
  scrapRate: number;
  /** Share of book value kept when equipment moves to another site. */
  redeployRate: number;
  /** Cost of taking the equipment down. */
  removalCost: number;
  gstRate: number;
  minLockInMonths: number;
  maxLockInMonths: number;
}

export interface QuoteInput {
  items: LineItem[];
  /** Government support received by the company for this site, if approved. */
  subsidy: number;
  lockInMonths: number;
  /** What the customer stops paying the DISCOM each month; see `gridSaving`. */
  gridCostAvoided: number;
}

export interface Quote {
  equipmentCost: number;
  netCost: number;
  lockInMonths: number;
  baseFee: number;
  gst: number;
  monthlyFee: number;
  gridCostAvoided: number;
  /** Negative when the customer would pay more than today. */
  monthlySaving: number;
  customerSaves: boolean;
  /** Month in which fees alone have repaid net cost and upkeep; null if never within the lock-in. */
  paybackMonth: number | null;
  redeployValueAtEnd: number;
}

/** Starting assumptions. Every value is editable by Operations and needs review before real use. */
export const DEFAULT_POLICY: PricingPolicy = {
  annualFinanceRate: 0.11,
  marginRate: 0.1,
  annualUpkeepRate: 0.015,
  monthlyServiceCost: 75,
  usefulLifeYears: 15,
  scrapRate: 0.1,
  redeployRate: 0.65,
  removalCost: 12_000,
  gstRate: 0.18,
  minLockInMonths: 24,
  maxLockInMonths: 120,
};

/** MNRE's company-owned (RESCO) guidelines, 28 Dec 2024, clause 4(b): project period of at least 5 years. */
export const SUBSIDY_MIN_MONTHS = 60;

/** Average solar output in units per kW per month. A site visit should replace this. */
export const UNITS_PER_KW_MONTH = 120;

export * from './tariff.ts';
export * from './energy.ts';
export * from './meter.ts';
export * from './estimate.ts';
export * from './promise.ts';

/** Battery sizes on offer. Costs are fitted-price assumptions and need supplier quotes. */
export const BATTERY_OPTIONS: LineItem[] = [5, 10].map((kwh) => ({
  sku: `BAT-${kwh}`,
  label: `Battery, ${kwh} kWh, fitted`,
  quantity: 1,
  unitCost: kwh * 15_000,
  usefulLifeYears: 10,
}));

export class PricingError extends Error {}

function requireNonNegative(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) throw new PricingError(`${name} must be zero or more`);
}

/** Largest system, in 0.5 kW steps, that does not generate more than the home uses. */
export function sizeSolar(monthlyUnits: number, roofLimitKw: number, unitsPerKw = UNITS_PER_KW_MONTH): number {
  requireNonNegative(monthlyUnits, 'monthlyUnits');
  requireNonNegative(roofLimitKw, 'roofLimitKw');
  if (!(unitsPerKw > 0)) throw new PricingError('unitsPerKw must be more than zero');
  return Math.floor(Math.min(monthlyUnits / unitsPerKw, roofLimitKw) * 2) / 2;
}

export function equipmentCost(items: LineItem[]): number {
  if (items.length === 0) throw new PricingError('Add at least one item');
  return items.reduce((sum, item) => {
    requireNonNegative(item.quantity, `${item.sku} quantity`);
    requireNonNegative(item.unitCost, `${item.sku} unit cost`);
    return sum + item.quantity * item.unitCost;
  }, 0);
}

/** What the equipment is worth to us if we take it back after `months`. Never negative. */
export function redeployValue(items: LineItem[], months: number, policy: PricingPolicy = DEFAULT_POLICY): number {
  const bookValue = items.reduce((sum, item) => {
    const age = Math.min(months / 12 / (item.usefulLifeYears ?? policy.usefulLifeYears), 1);
    return sum + item.quantity * item.unitCost * (1 - (1 - policy.scrapRate) * age);
  }, 0);
  return Math.max(0, bookValue * policy.redeployRate - policy.removalCost);
}

/** Take-back value we can count on: the subsidised share of the equipment is left out. */
function ownShareValue(items: LineItem[], cost: number, netCost: number, months: number, policy: PricingPolicy): number {
  return cost === 0 ? 0 : redeployValue(items, months, policy) * (netCost / cost);
}

function monthlyRate(policy: PricingPolicy): number {
  return policy.annualFinanceRate / 12;
}

/** Present value of one rupee paid at the end of each of `months` months. */
function annuity(rate: number, months: number): number {
  return rate === 0 ? months : (1 - (1 + rate) ** -months) / rate;
}

export function quote(input: QuoteInput, policy: PricingPolicy = DEFAULT_POLICY): Quote {
  const { lockInMonths, subsidy } = input;
  if (!Number.isInteger(lockInMonths) || lockInMonths < policy.minLockInMonths || lockInMonths > policy.maxLockInMonths) {
    throw new PricingError(`Lock-in must be ${policy.minLockInMonths} to ${policy.maxLockInMonths} whole months`);
  }
  requireNonNegative(subsidy, 'subsidy');
  requireNonNegative(input.gridCostAvoided, 'gridCostAvoided');
  if (subsidy > 0 && lockInMonths < SUBSIDY_MIN_MONTHS) {
    throw new PricingError(`Government support needs a term of at least ${SUBSIDY_MIN_MONTHS} months`);
  }

  const cost = equipmentCost(input.items);
  if (subsidy > cost) throw new PricingError('Subsidy cannot be more than the equipment cost');

  const netCost = cost - subsidy;
  const rate = monthlyRate(policy);
  const upkeep = (cost * policy.annualUpkeepRate) / 12 + policy.monthlyServiceCost;
  const residual = ownShareValue(input.items, cost, netCost, lockInMonths, policy);
  const toRecover = netCost * (1 + policy.marginRate) - residual / (1 + rate) ** lockInMonths;

  const baseFee = Math.ceil(toRecover / annuity(rate, lockInMonths) + upkeep);
  const gst = Math.round(baseFee * policy.gstRate);
  const monthlyFee = baseFee + gst;
  const gridCostAvoided = Math.round(input.gridCostAvoided);

  const contribution = baseFee - upkeep;
  const payback = contribution > 0 ? Math.ceil(netCost / contribution) : Infinity;

  return {
    equipmentCost: cost,
    netCost,
    lockInMonths,
    baseFee,
    gst,
    monthlyFee,
    gridCostAvoided,
    monthlySaving: gridCostAvoided - monthlyFee,
    customerSaves: gridCostAvoided > monthlyFee,
    paybackMonth: payback <= lockInMonths ? payback : null,
    redeployValueAtEnd: Math.round(residual),
  };
}

/**
 * Fee for leaving after `monthsServed`: the value today of the remaining fees and
 * final take-back value, less upkeep we no longer spend and what the equipment is worth now.
 */
export function exitFee(input: QuoteInput, monthsServed: number, policy: PricingPolicy = DEFAULT_POLICY): number {
  const q = quote(input, policy);
  if (!Number.isInteger(monthsServed) || monthsServed < 0) throw new PricingError('monthsServed must be a whole number');
  const remaining = q.lockInMonths - monthsServed;
  if (remaining <= 0) return 0;
  const rate = monthlyRate(policy);
  const upkeep = (q.equipmentCost * policy.annualUpkeepRate) / 12 + policy.monthlyServiceCost;
  const owed = (q.baseFee - upkeep) * annuity(rate, remaining) + q.redeployValueAtEnd / (1 + rate) ** remaining;
  const worthNow = ownShareValue(input.items, q.equipmentCost, q.netCost, monthsServed, policy);
  return Math.max(0, Math.round(owed - worthNow));
}
