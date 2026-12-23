'use client';
import { shortDate, time, useApi, type Live, type Ticket } from '@/lib/api';
import { Icon } from '@/ui/icons';
import { AskButton, isRunning, useSite, VisitCard } from '@/ui/site';
import { Thread } from '@/ui/Thread';

export default function Care() {
  const { site } = useSite();
  const { data } = useApi<{ tickets: Ticket[] }>('/tickets', { refreshInterval: 15_000 });
  const { data: now } = useApi<Live>(isRunning(site) ? `/sites/${site.id}/live` : null, { refreshInterval: 10_000 });
  const visit = site.visits.findLast((v) => v.status === 'booked');
  const past = site.visits.filter((v) => v.status === 'done').reverse();
  const plan = site.plan;
  const panels = plan?.items.find((i) => i.label.startsWith('Solar panel'))?.quantity;
  const kit: [string, string, string, boolean][] = !plan || !now ? [] : [
    ...(plan.systemKw ? [['Solar panels', `${panels} panels, ${plan.systemKw} kW, fitted ${shortDate(site.liveAt!)}`, now.fault === 'panels_dirty' ? 'Needs cleaning' : 'Healthy', now.fault !== 'panels_dirty'] as [string, string, string, boolean], ['Inverter', 'Turns solar power into power your home can use', now.fault === 'inverter_off' ? 'Stopped' : 'Healthy', now.fault !== 'inverter_off'] as [string, string, string, boolean]] : []),
    ...(plan.batteryKwh ? [['Battery', `${plan.batteryKwh} kWh, now at ${now.batteryKwh} kWh`, 'Healthy', true] as [string, string, string, boolean]] : []),
    ...(site.services.includes('Cooling') ? [['Air conditioner', '1.5 ton, serviced by us', 'Healthy', true] as [string, string, string, boolean]] : []),
    ...(site.services.includes('EV charging') ? [['EV charger', '7 kW home charger', 'Healthy', true] as [string, string, string, boolean]] : []),
    ['Smart meter', `Last reading at ${time(now.at)}`, 'Online', true],
  ];
  return (
    <div className="wrap col" style={{ gap: 36 }}>
      <div className="row" style={{ gap: 12 }}><div style={{ marginRight: 'auto' }}><h1>{!now ? 'Care' : now.fault ? 'We are on it' : 'Everything is working'}</h1><p className="mute" style={{ marginTop: 6 }}>{now ? `Last checked at ${time(now.at)}` : 'Visits and requests for your home'}</p></div><AskButton kind="Problem" className="b1" /></div>
      <div className="row" style={{ gap: '44px 72px', alignItems: 'flex-start' }}>
        <section className="col" style={{ flex: '1.3 1 min(480px, 100%)', minWidth: 0 }}>
          {kit.length > 0 && <><h2 style={{ marginBottom: 6 }}>Your equipment</h2>{kit.map(([t, d, s, ok]) => <div key={t} className="item"><span style={{ flex: 1 }}><strong style={{ fontSize: 19 }}>{t}</strong><br /><span className="mute">{d}</span></span><span className={ok ? 'pill ok' : 'pill no'}>{s}</span></div>)}
            {plan!.systemKw > 0 && <div className="panel tealt" style={{ marginTop: 22, display: 'flex', gap: 16 }}><Icon name="shield" size={32} /><p><strong>Our output promise</strong><br />If your roof makes less than 99% of the {plan!.promisedUnits.toLocaleString('en-IN')} units we promised over a year, we take the difference off your bill.</p></div>}</>}
          <h2 style={{ margin: '28px 0 6px' }}>Your requests</h2>{data?.tickets.length ? data.tickets.map((t) => <Thread key={t.id} ticket={t} />) : <p className="mute">Nothing open. If something looks wrong, tell us.</p>}
        </section>
        <div className="col" style={{ flex: '1 1 min(380px, 100%)', gap: 32 }}>
          {visit ? <VisitCard visit={visit} /> : <section className="panel soft"><h2>No visit booked</h2><p style={{ marginTop: 6 }}>We tell you here and by notification when one is.</p></section>}
          {past.length > 0 && <section><h2 style={{ marginBottom: 6 }}>Past visits</h2>{past.map((v) => <div key={v.id} className="item"><Icon name="check" /><span><strong>{v.kind === 'survey' ? 'Site visit' : v.kind === 'install' ? 'Installation' : 'Service visit'}</strong><br /><span className="mute small">{v.completedAt && shortDate(v.completedAt)}, {v.engineer}{v.note ? `. ${v.note}` : ''}</span></span></div>)}</section>}
        </div>
      </div>
    </div>
  );
}
