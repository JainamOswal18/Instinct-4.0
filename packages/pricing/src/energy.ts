/** Where each unit goes: monthly settlement, and one day hour by hour with an optional battery. */

export interface MonthSettlement {
  /** Units of the customer's use covered by the system. */
  covered: number;
  /** Units the customer still buys from the DISCOM. */
  fromGrid: number;
  /** Units left over at month end. They belong to the company and are never carried forward. */
  company: number;
}

function check(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be zero or more`);
}

/** Every calendar month is settled on its own. */
export function settleMonth(made: number, used: number): MonthSettlement {
  check(made, 'made');
  check(used, 'used');
  return { covered: Math.min(made, used), fromGrid: Math.max(0, used - made), company: Math.max(0, made - used) };
}

export interface BatteryConfig {
  capacityKwh: number;
  /** Share kept charged for power cuts, 0 to 1. */
  reserve: number;
  maxPowerKw: number;
  /** Share of stored energy that comes back out. */
  efficiency: number;
}

export interface DayResult {
  gridImport: number[];
  gridExport: number[];
  /** Battery charge at the end of each hour; zeros without a battery. */
  stored: number[];
  /** Units drawn from the grid between 6 pm and 11 pm. */
  eveningImport: number;
  totalExport: number;
  /** Units lost in charging and discharging. */
  losses: number;
}

/**
 * Hourly flows for a repeating day. Solar feeds the home, then the battery, then the grid.
 * The battery only supplies the home, and never dips below its reserve while the grid is up.
 */
export function simulateDay(solar: number[], use: number[], battery?: BatteryConfig): DayResult {
  if (solar.length !== 24 || use.length !== 24) throw new RangeError('Give 24 hourly values');
  [...solar, ...use].forEach((v) => check(v, 'hourly value'));
  if (battery) {
    check(battery.capacityKwh, 'capacityKwh');
    check(battery.maxPowerKw, 'maxPowerKw');
    if (!(battery.reserve >= 0 && battery.reserve <= 1)) throw new RangeError('reserve must be 0 to 1');
    if (!(battery.efficiency > 0 && battery.efficiency <= 1)) throw new RangeError('efficiency must be above 0, up to 1');
  }
  const floor = battery ? battery.capacityKwh * battery.reserve : 0;
  let stored = floor;
  let gridImport: number[] = [];
  let gridExport: number[] = [];
  let storedByHour: number[] = [];
  let losses = 0;

  // The first pass only settles the overnight charge; the second is the day we report.
  for (let pass = 0; pass < 2; pass++) {
    gridImport = [];
    gridExport = [];
    storedByHour = [];
    losses = 0;
    const start = stored;
    for (let h = 0; h < 24; h++) {
      let spare = Math.max(0, solar[h] - use[h]);
      let need = Math.max(0, use[h] - solar[h]);
      if (battery) {
        const charge = Math.min(spare, battery.maxPowerKw, (battery.capacityKwh - stored) / battery.efficiency);
        stored += charge * battery.efficiency;
        spare -= charge;
        const discharge = Math.min(need, battery.maxPowerKw, stored - floor);
        stored -= discharge;
        need -= discharge;
      }
      gridImport.push(need);
      gridExport.push(spare);
      storedByHour.push(stored);
    }
    losses = sum(solar) + sum(gridImport) - sum(use) - sum(gridExport) - (stored - start);
  }
  return { gridImport, gridExport, stored: storedByHour, eveningImport: sum(gridImport.slice(18, 23)), totalExport: sum(gridExport), losses };
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
