/**
 * Simulated smart meter. Readings are a pure function of the site and the time, so every
 * screen, bill and test agrees without a background job. All hours are Indian time.
 */
import { simulateDay, type BatteryConfig } from './energy.ts';

export interface MeterSite {
  /** Any stable text; gives the site its own weather and habits. */
  id: string;
  systemKw: number;
  monthlyUnits: number;
  battery?: BatteryConfig;
}

export interface MeterFault {
  kind: FaultKind;
  startsAt: number;
  /** Missing while the fault is still there. */
  endsAt?: number;
}

export type FaultKind = 'inverter_off' | 'panels_dirty';

export interface DayReading {
  /** YYYY-MM-DD in Indian time. */
  date: string;
  solar: number[];
  use: number[];
  gridImport: number[];
  gridExport: number[];
  stored: number[];
}

export interface LiveReading {
  at: number;
  solarKw: number;
  useKw: number;
  /** Positive when drawing from the grid, negative when sending to it. */
  gridKw: number;
  batteryKwh: number;
  expectedSolarKw: number;
  fault: FaultKind | null;
}

const SOLAR = [0, 0, 0, 0, 0, 0, 0.05, 0.25, 0.7, 1.15, 1.55, 1.8, 1.85, 1.75, 1.4, 0.95, 0.45, 0.1, 0, 0, 0, 0, 0, 0];
const USE = [0.3, 0.3, 0.25, 0.25, 0.3, 0.45, 0.7, 0.8, 0.6, 0.45, 0.4, 0.4, 0.45, 0.5, 0.5, 0.45, 0.5, 0.6, 0.8, 1.1, 1.2, 1.1, 0.8, 0.5];
const SOLAR_DAY = SOLAR.reduce((a, b) => a + b, 0);
const USE_DAY = USE.reduce((a, b) => a + b, 0);
/** Seasonal output, January first. Averages 1 over the year; the monsoon is the low point. */
const SOLAR_SEASON = [1.02, 1.1, 1.18, 1.2, 1.17, 0.88, 0.7, 0.72, 0.92, 1.05, 1.04, 1.02];
const USE_SEASON = [0.9, 0.93, 1.03, 1.16, 1.2, 1.07, 0.98, 0.96, 0.96, 0.98, 0.93, 0.9];
const FAULT_OUTPUT: Record<FaultKind, number> = { inverter_off: 0, panels_dirty: 0.55 };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const IST = 5.5 * HOUR;

export function istDate(at: number): string {
  return new Date(at + IST).toISOString().slice(0, 10);
}

/** The instant an Indian calendar day begins. */
export function istMidnight(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) - IST;
}

function istHour(at: number): number {
  return ((at + IST) % DAY) / HOUR;
}

/** Repeatable number from 0 to 1 for a piece of text. */
function chance(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

function faultAt(faults: MeterFault[], at: number): FaultKind | null {
  return faults.find((f) => f.startsAt <= at && at < (f.endsAt ?? Infinity))?.kind ?? null;
}

function healthyDay(site: MeterSite, date: string): { solar: number[]; use: number[] } {
  const month = Number(date.slice(5, 7)) - 1;
  const weekend = [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());
  const sky = 0.8 + 0.4 * chance(`${date}:sky`);
  const habits = 0.92 + 0.16 * chance(`${site.id}:${date}:use`);
  const solarScale = (site.systemKw * 4 * SOLAR_SEASON[month] * sky) / SOLAR_DAY;
  const useScale = ((site.monthlyUnits / 30) * USE_SEASON[month] * habits * (weekend ? 1.08 : 0.97)) / USE_DAY;
  return { solar: SOLAR.map((v) => v * solarScale), use: USE.map((v) => v * useScale) };
}

/** A whole Indian day, hour by hour. */
export function readDay(site: MeterSite, date: string, faults: MeterFault[] = []): DayReading {
  const start = istMidnight(date);
  const { solar: healthy, use } = healthyDay(site, date);
  const solar = healthy.map((v, h) => {
    const fault = faultAt(faults, start + h * HOUR + HOUR / 2);
    return fault ? v * FAULT_OUTPUT[fault] : v;
  });
  const { gridImport, gridExport, stored } = simulateDay(solar, use, site.battery);
  return { date, solar, use, gridImport, gridExport, stored };
}

/** Readings between two instants, cut to whole hours, one entry per Indian day. */
export function readDays(site: MeterSite, from: number, to: number, faults: MeterFault[] = []): DayReading[] {
  const days: DayReading[] = [];
  for (let at = istMidnight(istDate(from)); at < to; at += DAY) {
    const day = readDay(site, istDate(at), faults);
    const keep = (v: number, h: number) => (at + h * HOUR >= from && at + (h + 1) * HOUR <= to ? v : 0);
    days.push({
      date: day.date,
      solar: day.solar.map(keep),
      use: day.use.map(keep),
      gridImport: day.gridImport.map(keep),
      gridExport: day.gridExport.map(keep),
      stored: day.stored.map(keep),
    });
  }
  return days;
}

export function totals(days: DayReading[]): { made: number; used: number } {
  const add = (pick: (d: DayReading) => number[]) => days.reduce((sum, d) => sum + pick(d).reduce((a, b) => a + b, 0), 0);
  return { made: add((d) => d.solar), used: add((d) => d.use) };
}

/** Power at this moment, moving smoothly between hours. */
export function readLive(site: MeterSite, at: number, faults: MeterFault[] = []): LiveReading {
  const day = healthyDay(site, istDate(at));
  const hour = istHour(at);
  const smooth = (values: number[]) => {
    const x = hour - 0.5;
    const i = Math.floor(x);
    const [a, b] = [values[(i + 24) % 24], values[(i + 1) % 24]];
    return a + (b - a) * (x - i);
  };
  const flicker = 0.97 + 0.06 * chance(`${site.id}:${Math.floor(at / 5000)}`);
  const fault = faultAt(faults, at);
  const expectedSolarKw = smooth(day.solar) * flicker;
  const solarKw = expectedSolarKw * (fault ? FAULT_OUTPUT[fault] : 1);
  const useKw = smooth(day.use) * (1.97 - flicker);
  let gridKw = useKw - solarKw;
  let batteryKwh = 0;
  if (site.battery) {
    const today = readDay(site, istDate(at), faults);
    const h = Math.floor(hour);
    batteryKwh = today.stored[h];
    const before = today.stored[(h + 23) % 24];
    const change = batteryKwh - before;
    // The battery's flow is an hourly average but use and sun move within the hour, so let it only
    // shrink what the grid carries. It never fills from the grid or empties into it.
    if (change > 0 && gridKw < 0) gridKw = today.gridExport[h] < 1e-9 ? 0 : Math.min(0, gridKw + change / site.battery.efficiency);
    else if (change < 0 && gridKw > 0) gridKw = today.gridImport[h] < 1e-9 ? 0 : Math.max(0, gridKw + change);
  }
  return { at, solarKw, useKw, gridKw, batteryKwh, expectedSolarKw, fault };
}
