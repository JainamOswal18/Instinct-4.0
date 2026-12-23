'use client';
import Link from 'next/link';
import { useApi, type Ticket } from '@/lib/api';
import { Wait } from '@/ui/parts';
import { Thread } from '@/ui/Thread';

export default function Requests() {
  const { data, error } = useApi<{ tickets: Ticket[] }>('/tickets', { refreshInterval: 15_000 });
  if (!data) return <Wait error={error} />;
  const open = data.tickets.filter((t) => t.status !== 'Fixed');
  const done = data.tickets.filter((t) => t.status === 'Fixed');
  const list = (rows: Ticket[]) => rows.map((t) => <div key={t.id}><Thread ticket={t} staff /><Link className="small" href={`/ops/sites/${t.siteId}`}>Open {t.customer}&rsquo;s home</Link></div>);
  return <div className="col" style={{ gap: 28, maxWidth: 860 }}><h1>Requests</h1><section><h2>Open</h2>{open.length ? list(open) : <p className="mute" style={{ marginTop: 8 }}>Nothing open.</p>}</section>{done.length > 0 && <section><h2>Fixed</h2>{list(done)}</section>}</div>;
}
