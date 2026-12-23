/** First price shown before a visit, and the standard equipment list it is built from. */
import { DEFAULT_POLICY, quote, sizeSolar, UNITS_PER_KW_MONTH, type LineItem, type PricingPolicy } from './index.ts';
import { gridSaving, homeBill, MSEDCL_HOME_2026, unitsFromBill } from './tariff.ts';

/** Starting costs by item. The materials list in the database replaces these for real plans. */
export const STANDARD_COSTS: Record<string, { label: string; unitCost: number; usefulLifeYears?: number }> = {
  'PANEL-500': { label: 'Solar panel, 500 W', unitCost: 14_000 },
  'INV-3': { label: 'Inverter, up to 3 kW', unitCost: 32_000 },
  'INV-5': { label: 'Inverter, up to 5 kW', unitCost: 45_000 },
  'INV-10': { label: 'Inverter, up to 10 kW', unitCost: 80_000 },
  'FRAME-KW': { label: 'Roof structure, per kW', unitCost: 6_000 },
  'WIRING': { label: 'Wiring and protection', unitCost: 13_000 },
  'LABOUR-KW': { label: 'Installation labour, per kW', unitCost: 6_000 },
  'BAT-5': { label: 'Battery, 5 kWh, fitted', unitCost: 75_000, usefulLifeYears: 10 },
  'BAT-10': { label: 'Battery, 10 kWh, fitted', unitCost: 150_000, usefulLifeYears: 10 },
  'AC-15': { label: 'Inverter AC, 1.5 ton, fitted', unitCost: 48_000, usefulLifeYears: 10 },
  'EV-7': { label: 'EV charger, 7 kW, fitted', unitCost: 38_000, usefulLifeYears: 10 },
};

export type Costs = typeof STANDARD_COSTS;
export const MAX_HOME_KW = 10;

export function standardItems(
  want: { solarKw: number; batteryKwh?: number; cooling?: boolean; ev?: boolean },
  costs: Costs = STANDARD_COSTS,
): LineItem[] {
  const line = (sku: string, quantity: number): LineItem => {
    const cost = costs[sku];
    if (!cost) throw new RangeError(`No cost for ${sku}`);
    return { sku, quantity, ...cost };
  };
  const items: LineItem[] = [];
  const kw = want.solarKw;
  if (kw > MAX_HOME_KW) throw new RangeError(`Home systems go up to ${MAX_HOME_KW} kW`);
  if (kw > 0) {
    items.push(
      line('PANEL-500', kw * 2),
      line(kw <= 3 ? 'INV-3' : kw <= 5 ? 'INV-5' : 'INV-10', 1),
      line('FRAME-KW', kw),
      line('WIRING', 1),
      line('LABOUR-KW', kw),
    );
  }
  if (want.batteryKwh) items.push(line(`BAT-${want.batteryKwh}`, 1));
  if (want.cooling) items.push(line('AC-15', 1));
  if (want.ev) items.push(line('EV-7', 1));
  return items;
}

export interface EstimateInput {
  /** Give either units or the usual bill. */
  monthlyUnits?: number;
  monthlyBill?: number;
  sanctionedLoadKw?: number;
  batteryKwh?: 0 | 5 | 10;
  lockInMonths: number;
}

export interface Estimate {
  systemKw: number;
  monthlyUnits: number;
  billToday: number;
  billAfter: number;
  fee: number;
  feeLow: number;
  feeHigh: number;
  /** Negative when the customer would pay more than today. */
  saving: number;
}

/** Null when the home uses too little for solar to make sense. */
export function estimate(input: EstimateInput, policy: PricingPolicy = DEFAULT_POLICY, costs: Costs = STANDARD_COSTS): Estimate | null {
  const units = input.monthlyUnits ?? unitsFromBill(input.monthlyBill ?? 0, MSEDCL_HOME_2026);
  const kw = sizeSolar(units, Math.min(input.sanctionedLoadKw ?? MAX_HOME_KW, MAX_HOME_KW));
  if (kw < 1) return null;
  const covered = kw * UNITS_PER_KW_MONTH;
  const q = quote(
    {
      items: standardItems({ solarKw: kw, batteryKwh: input.batteryKwh }, costs),
      subsidy: 0,
      lockInMonths: input.lockInMonths,
      gridCostAvoided: gridSaving(units, covered, MSEDCL_HOME_2026),
    },
    policy,
  );
  const round = (n: number) => Math.round(n / 50) * 50;
  return {
    systemKw: kw,
    monthlyUnits: units,
    billToday: homeBill(units, MSEDCL_HOME_2026),
    billAfter: homeBill(Math.max(0, units - covered), MSEDCL_HOME_2026),
    fee: q.monthlyFee,
    feeLow: round(q.monthlyFee * 0.95),
    feeHigh: round(q.monthlyFee * 1.1),
    saving: q.monthlySaving,
  };
}
