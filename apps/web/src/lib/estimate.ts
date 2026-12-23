'use client';
import { useEffect, useMemo, useState } from 'react';
import { estimate, type Estimate } from '@eaas/pricing';
import { api } from './api';

type Input = Parameters<typeof estimate>[0];

/** An instant estimate from the standard costs, then the same sum with the costs our team uses today. */
export function useEstimate(input: Input | null): Estimate | null {
  const key = input && JSON.stringify(input);
  const quick = useMemo(() => (key ? estimate(JSON.parse(key)) : null), [key]);
  const [exact, setExact] = useState<{ key: string; value: Estimate | null } | null>(null);
  useEffect(() => {
    if (!key) return;
    let stale = false;
    const timer = setTimeout(() => {
      api<{ estimate: Estimate | null }>('/estimate', 'POST', JSON.parse(key)).then((r) => { if (!stale) setExact({ key, value: r.estimate }); }).catch(() => {});
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [key]);
  return exact && exact.key === key ? exact.value : quick;
}
