'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useApi, type Energy } from '@/lib/api';
import { Wait } from '@/ui/parts';
import { isRunning, NotYet, useSite } from '@/ui/site';

const TABS = [['day', 'Day', 'today'], ['week', 'Week', 'this week'], ['month', 'Month', 'over these months']] as const;

export default function EnergyPage() {
  const { site } = useSite();
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS[1]);
  const { data, error } = useApi<Energy>(isRunning(site) ? `/sites/${site.id}/energy?period=${tab[0]}` : null, { keepPreviousData: true, refreshInterval: 60_000 });
  if (!isRunning(site)) return <NotYet title="Your energy" />;
  if (!data) return <Wait error={error} />;
  const { made, used } = data.total;
  const most = Math.max(0.1, ...data.bars.flatMap((b) => [b.made, b.used]));
  const solar = site.plan!.systemKw > 0;
  const line = !solar ? `Your home used ${used} units ${tab[2]}.` : made >= used ? `Your roof made ${made} units ${tab[2]}, more than the ${used} your home used.` : `Your roof made ${made} units ${tab[2]}. Your home used ${used}.`;
  const m = data.month;
  const share = m.used ? (m.covered / m.used) * 100 : 0;
  return (
    <div className="wrap col" style={{ gap: 32 }}>
      <div className="row" style={{ gap: 16 }}><h1 style={{ marginRight: 'auto' }}>Your energy</h1><div role="group" aria-label="Period" className="soft" style={{ display: 'flex', gap: 4, borderRadius: 999, padding: 4 }}>{TABS.map((t) => { const on = t[0] === tab[0]; return <button key={t[0]} type="button" aria-pressed={on} onClick={() => setTab(t)} style={{ minHeight: 44, padding: '0 20px', border: 0, borderRadius: 999, fontWeight: 600, background: on ? 'var(--brand)' : 'transparent', color: on ? 'var(--on)' : 'var(--ink)' }}>{t[1]}</button>; })}</div></div>
      <section className="col" style={{ gap: 14 }}>
        <p style={{ fontSize: 'clamp(20px,5.4vw,26px)', fontWeight: 600, maxWidth: '32em' }}>{line}</p>
        <div className="row" style={{ gap: '8px 24px' }}>{[['var(--sun)', 'Made by your roof'], ['var(--brand)', 'Used by your home']].map(([c, t]) => <span key={t} className="row" style={{ gap: 8 }}><span aria-hidden="true" style={{ width: 18, height: 18, background: c, borderRadius: 4 }} />{t}</span>)}<span className="mute small">Units (kWh)</span></div>
        <div role="img" aria-label={data.bars.map((b) => `${b.label}: made ${b.made}, used ${b.used}`).join('. ')} style={{ display: 'flex', alignItems: 'flex-end', gap: 'clamp(5px,1.2vw,14px)', height: 'clamp(240px,40vw,300px)' }}>{data.bars.map((b) => (
          <div key={b.label} className="col" style={{ flex: '1 1 0', minWidth: 0, maxWidth: 190, justifyContent: 'flex-end', gap: 8 }}><div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, borderBottom: '2px solid var(--mute)' }}>{([[b.made, 'var(--sun)'], [b.used, 'var(--brand)']] as const).map(([v, c]) => <span key={c} title={`${v} units`} style={{ flex: 1, height: `calc((clamp(240px, 40vw, 300px) - 60px) * ${(v / most).toFixed(3)})`, background: c, borderRadius: '6px 6px 0 0' }} />)}</div><span className="mute" style={{ textAlign: 'center', fontSize: 'clamp(13px,3.6vw,16px)', whiteSpace: 'nowrap' }}>{b.label}</span></div>))}</div>
      </section>
      <div className="cols">
        <section className="col" style={{ gap: 10 }}><h2>Where {m.name}&rsquo;s power came from</h2><div aria-hidden="true" style={{ display: 'flex', height: 30, gap: 3, margin: '4px 0' }}><span style={{ width: `${share}%`, background: 'var(--sun)', borderRadius: '8px 3px 3px 8px' }} /><span style={{ flex: 1, background: 'var(--mute)', borderRadius: '3px 8px 8px 3px' }} /></div>
          <div className="between"><span>Your roof, after grid credit</span><strong>{m.covered} units</strong></div><div className="between"><span>The grid</span><strong>{m.fromGrid} units</strong></div>{m.company > 0 && <div className="between"><span>Left over so far, ours at month end</span><strong>{m.company} units</strong></div>}<p className="mute small">So far this month. Extra daytime units go to the grid and are set against what you use at night.</p></section>
        {solar && <section className="col" style={{ gap: 10 }}><h2>Is it working as it should?</h2><p style={{ fontSize: 40, fontWeight: 600, lineHeight: 1 }}>{m.health === null ? 'Too early' : `${m.health}%`}</p><p>{m.health === null ? 'We need a day of sun first.' : m.health >= 97 ? 'Your roof is making what we expect in this month’s weather.' : 'Below what we expect in this month’s weather. We are looking into it.'}</p><p className="mute small">This contract year: {data.year.made.toLocaleString('en-IN')} of {data.year.promised.toLocaleString('en-IN')} promised units.</p><Link href="/app/care" className="tapline" style={{ fontWeight: 600 }}>See equipment health</Link></section>}
        <section className="col" style={{ gap: 10 }}><h2>Ways to use less</h2><p><strong>Start with the evening.</strong> Use usually peaks around 8 pm, so that is where small changes add up.</p><p><strong>Any hour counts.</strong> Extra daytime units are set against your evening use in the same month, so a unit saved helps whenever you save it.</p><a className="b2" href={`/v1/sites/${site.id}/energy.csv`} download>Download my data</a></section>
      </div>
    </div>
  );
}
