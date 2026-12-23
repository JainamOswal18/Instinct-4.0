'use client';
import Link from 'next/link';
import { inr, shortDate, useApi, type SiteRow } from '@/lib/api';
import { Wait } from '@/ui/parts';

/** Work that waits on the team, most urgent first. */
const QUEUES: [string, (s: SiteRow) => boolean, string][] = [
  ['Homes with an open request', (s) => s.openTickets > 0, 'Look into it'], ['Plans to price', (s) => s.status === 'VISIT_DONE', 'Price the plan'], ['Visits to book', (s) => s.status === 'PHOTOS_SENT', 'Book a visit'], ['Installations to book', (s) => s.status === 'PAID', 'Book the installation'],
];

export default function Today() {
  const { data, error } = useApi<{ sites: SiteRow[] }>('/sites', { refreshInterval: 15_000 });
  const { data: money } = useApi<{ collected: number; overdue: number; monthly: number }>('/ops/money', { refreshInterval: 30_000 });
  if (!data) return <Wait error={error} />;
  const queues = QUEUES.map(([t, test, verb]) => [t, data.sites.filter(test), verb] as const).filter(([, list]) => list.length);
  const n = queues.reduce((sum, [, l]) => sum + l.length, 0);
  return (
    <div className="col" style={{ gap: 32 }}>
      <h1>{n ? `${n} thing${n > 1 ? 's' : ''} to do today` : 'All caught up'}</h1>
      <div className="row" style={{ gap: '40px 64px', alignItems: 'flex-start' }}>
        <div className="col" style={{ flex: '2 1 min(480px, 100%)', gap: 28 }}>{queues.map(([t, list, verb]) => <section key={t}><h2 style={{ marginBottom: 4 }}>{t}</h2>{list.map((s) => <Link key={s.id} href={`/ops/sites/${s.id}`} className="item"><span style={{ flex: 1 }}><strong>{s.customer}</strong><br /><span className="mute small">{s.address}. Waiting since {shortDate((t.includes('request') && s.ticketAt) || s.movedAt)}</span></span><span style={{ color: 'var(--brand)', fontWeight: 600 }}>{verb}</span></Link>)}</section>)}{!n && <p>Nothing is waiting on your team.</p>}</div>
        <aside className="col" style={{ flex: '1 1 min(280px, 100%)', gap: 24 }}>
          {money && <section className="panel blue"><p>Subscriptions each month, with GST</p><p style={{ fontSize: 44, fontWeight: 600, lineHeight: 1.1 }}>{inr(money.monthly)}</p><p style={{ marginTop: 6 }}>From {data.sites.filter((s) => s.status === 'LIVE').length} live homes. {inr(money.collected)} collected so far{money.overdue ? `, ${inr(money.overdue)} overdue` : ''}.</p></section>}
          <section><h2 style={{ marginBottom: 6 }}>Waiting on others</h2><dl>{([['Photos from customers', 'ESTIMATED'], ['Site visits', 'VISIT_BOOKED'], ['Customers deciding', 'PLAN_SENT'], ['First payments', 'ACCEPTED'], ['Installations under way', 'INSTALLING']] as const).map(([t, s]) => <div key={s} className="kv"><dt>{t}</dt><dd><strong>{data.sites.filter((x) => x.status === s).length}</strong></dd></div>)}</dl></section>
        </aside>
      </div>
    </div>
  );
}
