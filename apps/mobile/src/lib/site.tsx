import { createContext, useContext } from 'react';
import type { ApiFail, Me, Site } from './api';

export const SiteContext = createContext<{ site: Site; me: Me; old: boolean; reload: () => Promise<void>; error: ApiFail | null } | null>(null);
export const useSite = () => useContext(SiteContext)!;
export const isRunning = (s: Site) => Boolean(s.liveAt && s.contract && s.plan);
