'use client';
import Link from 'next/link';
import { longDate, useApi } from '@/lib/api';
import { Wait } from '@/ui/parts';

interface Row { id: string; siteId: string; kind: string; day: string; slot: string; confirmed: boolean; status: string; engineer: string; customer: string; address: string }
const NAMES: Record<string, string> = { survey: 'Site visit', install: 'Installation', service: 'Service' };

export default function Visits() {
  const { data, error } = useApi<{ visits: Row[] }>('/ops/visits');
  if (!data) return <Wait error={error} />;
  const booked = data.visits.filter((v) => v.status === 'booked').sort((a, b) => a.day.localeCompare(b.day));
  const done = data.visits.filter((v) => v.status === 'done');
  const table = (rows: Row[]) => <div className="scroll"><table style={{ minWidth: 700 }}><thead><tr><th scope="col">Day</th><th scope="col">Customer</th><th scope="col">Type</th><th scope="col">Engineer</th><th scope="col">Customer confirmed</th></tr></thead><tbody>{rows.map((v) => <tr key={v.id}><td>{longDate(v.day)}<br /><span className="mute small">{v.slot}</span></td><th scope="row"><Link href={`/ops/sites/${v.siteId}`} style={{ fontWeight: 600 }}>{v.customer}</Link><br /><span className="mute small">{v.address}</span></th><td>{NAMES[v.kind]}</td><td>{v.engineer}</td><td>{v.confirmed ? 'Yes' : v.status === 'done' ? '' : 'Not yet'}</td></tr>)}</tbody></table></div>;
  return <div className="col" style={{ gap: 28 }}><h1>Visits and installs</h1><section><h2 style={{ marginBottom: 8 }}>Coming up</h2>{booked.length ? table(booked) : <p className="mute">Nothing booked.</p>}</section><section><h2 style={{ marginBottom: 8 }}>Finished</h2>{done.length ? table(done) : <p className="mute">None yet.</p>}</section></div>;
}
