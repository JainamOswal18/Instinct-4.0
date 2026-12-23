import { createContext, useContext } from 'react';
import type { ApiFail, Me, Site } from './api';

export const SiteContext = createContext<{ site: Site; me: Me; old: boolean; reload: () => Promise<void>; error: ApiFail | null } | null>(null);
export const useSite = () => useContext(SiteContext)!;
/** For example "3 kW solar and 5 kWh battery", or the add-ons when there is neither. */
export const systemName = (p: { systemKw: number; batteryKwh: number }, services: string[]) => [p.systemKw ? `${p.systemKw} kW solar` : '', p.batteryKwh ? `${p.batteryKwh} kWh battery` : ''].filter(Boolean).join(' and ') || services.join(' and ');
export const isRunning = (s: Site) => s.status === 'LIVE' && Boolean(s.contract && s.plan);
