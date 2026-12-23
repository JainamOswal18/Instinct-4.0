import Link from 'next/link';
import { STATUS_LABEL } from '@eaas/contract';
import { shortDate, type SiteRow } from '@/lib/api';

export function SiteTable({ sites, empty = 'No homes here.' }: { sites: SiteRow[]; empty?: string }) {
  if (!sites.length) return <p className="mute">{empty}</p>;
  return (
    <div className="scroll"><table style={{ minWidth: 680 }}>
      <thead><tr><th scope="col">Customer</th><th scope="col">Area</th><th scope="col">Services</th><th scope="col">Status</th><th scope="col">Since</th></tr></thead>
      <tbody>{sites.map((s) => <tr key={s.id}><th scope="row"><Link href={`/ops/sites/${s.id}`} style={{ fontWeight: 600 }}>{s.customer}</Link></th><td>{s.address}</td><td>{s.services.join(', ')}</td><td><span className={`pill${s.openTickets && s.status === 'LIVE' ? ' no' : s.status === 'LIVE' ? ' ok' : s.status === 'CANCELLED' || s.status === 'ENDED' ? '' : ' wait'}`}>{s.openTickets && s.status === 'LIVE' ? 'Live, open request' : STATUS_LABEL[s.status]}</span></td><td>{shortDate(s.movedAt)}</td></tr>)}</tbody>
    </table></div>
  );
}
