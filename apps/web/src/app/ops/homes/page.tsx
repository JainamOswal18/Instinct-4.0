'use client';
import { useState } from 'react';
import { useApi, type SiteRow } from '@/lib/api';
import { Chips, Field, Wait } from '@/ui/parts';
import { SiteTable } from '@/ui/SiteTable';

const SHOW = { All: () => true, 'Signing up': (s: SiteRow) => ['ESTIMATED', 'PHOTOS_SENT', 'VISIT_BOOKED', 'VISIT_DONE', 'PLAN_SENT', 'ACCEPTED'].includes(s.status), Installing: (s: SiteRow) => ['PAID', 'INSTALLING'].includes(s.status), Live: (s: SiteRow) => s.status === 'LIVE', Closed: (s: SiteRow) => ['ENDED', 'CANCELLED'].includes(s.status) };
type Show = keyof typeof SHOW;

export default function Homes() {
  const { data, error } = useApi<{ sites: SiteRow[] }>('/sites');
  const [show, setShow] = useState<Show>('All');
  const [find, setFind] = useState('');
  if (!data) return <Wait error={error} />;
  const list = data.sites.filter((s) => SHOW[show](s) && `${s.customer} ${s.address}`.toLowerCase().includes(find.trim().toLowerCase()));
  return <div className="col" style={{ gap: 24 }}><h1>Homes</h1><div className="row" style={{ gap: '16px 40px', alignItems: 'flex-end' }}><div style={{ flex: '1 1 260px', maxWidth: 360 }}><Field label="Find by name or area" type="search" value={find} onChange={(e) => setFind(e.target.value)} /></div><Chips label="Show" options={Object.keys(SHOW) as Show[]} value={show} onPick={setShow} /></div><SiteTable sites={list} empty="No homes match." /></div>;
}
