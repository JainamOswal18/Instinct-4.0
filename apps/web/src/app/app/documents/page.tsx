'use client';
import Link from 'next/link';
import { inr, shortDate, useApi, type Invoice } from '@/lib/api';
import { Icon, type IconName } from '@/ui/icons';
import { billName, useSite } from '@/ui/site';

const PHOTOS: Record<string, string> = { roof: 'Roof', meter: 'Meter', switchboard: 'Switchboard', parking: 'Parking spot', survey: 'Site visit', install: 'Installation', problem: 'Problem' };

export default function Documents() {
  const { site } = useSite();
  const { contract: c } = site;
  const { data } = useApi<{ invoices: Invoice[] }>(c ? `/sites/${site.id}/invoices` : null);
  const done = site.visits.filter((v) => v.completedAt);
  const row = (key: string, icon: IconName, title: string, when: string, href?: string) => {
    const inside = <><Icon name={icon} /><span style={{ flex: 1 }}>{title}</span><span className="mute small" style={{ textAlign: 'right' }}>{when}</span></>;
    return href ? <Link key={key} href={href} className="item">{inside}</Link> : <div key={key} className="item">{inside}</div>;
  };
  return (
    <div className="wrap col" style={{ gap: 32 }}>
      <div><h1>Documents</h1><p className="mute" style={{ marginTop: 8 }}>Your agreement, bills, visit records and photos in one place.</p></div>
      <div className="cols">
        <section><h2 style={{ marginBottom: 6 }}>Agreement</h2>{c ? row('a', 'doc', 'Subscription agreement', `Signed ${shortDate(c.signedAt)}`, '/app/agreement') : <p className="mute">{site.status === 'PLAN_SENT' ? <>Your agreement is ready to read and sign on <Link href="/app/review">your plan</Link>.</> : 'Your agreement appears here once you accept a plan.'}</p>}</section>
        <section><h2 style={{ marginBottom: 6 }}>Bills</h2>{data?.invoices.map((i) => row(i.id, 'bill', `${billName(i)}, ${inr(i.total)}`, i.paidAt ? `Paid ${shortDate(i.paidAt)}` : `Due ${shortDate(i.dueAt)}`, `/app/bills?bill=${i.id}`))}{!c && <p className="mute">Your first bill appears when you accept a plan.</p>}</section>
        <section><h2 style={{ marginBottom: 6 }}>Visits and safety</h2>{done.map((v) => row(v.id, v.kind === 'install' ? 'shield' : 'tool', v.kind === 'survey' ? `Site visit by ${v.engineer}` : v.kind === 'install' ? 'Installed and safety test passed' : `Service visit by ${v.engineer}`, shortDate(v.completedAt!)))}{!done.length && <p className="mute">A record of each visit appears here when it is finished.</p>}</section>
        <section><h2 style={{ marginBottom: 10 }}>Photos of your home</h2>{site.photos.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(130px,1fr))', gap: 12 }}>{site.photos.map((p) => <a key={p.id} href={`/v1/photos/${p.id}`} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}><img src={`/v1/photos/${p.id}`} alt={`${PHOTOS[p.kind] ?? p.kind} photo`} loading="lazy" style={{ width: '100%', height: 100, objectFit: 'cover', borderRadius: 14, display: 'block' }} /><span className="small">{PHOTOS[p.kind] ?? p.kind}</span></a>)}</div> : <p className="mute">No photos yet.</p>}</section>
      </div>
    </div>
  );
}
