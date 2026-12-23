'use client';
import Link from 'next/link';
import { inr, longDate, years } from '@/lib/api';
import { useSite } from '@/ui/site';

export default function Agreement() {
  const { site } = useSite();
  const { contract: c, plan } = site;
  if (!c || !plan) return <div className="wrap col" style={{ gap: 14 }}><h1>No agreement yet</h1><p>{site.status === 'PLAN_SENT' ? 'Read your plan first. You sign at the end of it.' : 'Your agreement appears here once you accept a plan.'}</p><Link className="b1" href={site.status === 'PLAN_SENT' ? '/app/review' : '/app'}>{site.status === 'PLAN_SENT' ? 'Review my plan' : 'See where things are'}</Link></div>;
  const chosen = plan.options.find((o) => o.months === c.months);
  const rows: [string, string][] = [
    ['Customer', site.customer.name], ['Home', `${site.address}, ${site.pin}`], ['Consumer number', site.profile.consumerNumber], ['PAN', `Ends in ${site.identity?.panLast4 ?? '—'}`], ['Lock-in', `${years(c.months)} from switch-on`],
    ['Monthly fee', `${inr(c.base)} plus ${inr(c.gst)} GST, ${inr(c.fee)} in total`], ['Exit fee after 2 years', chosen ? inr(chosen.exitAfter24) : '—'], ['Promised output', plan.systemKw ? `${plan.promisedUnits.toLocaleString('en-IN')} units a year` : 'Does not apply'],
  ];
  return (
    <article className="wrap col" style={{ gap: 22, maxWidth: 820 }}>
      <div className="between noprint"><Link href="/app/plan">Back to my plan</Link><button type="button" className="b2" onClick={() => window.print()}>Print or save as PDF</button></div>
      <h1>Subscription agreement</h1><dl>{rows.map(([k, v]) => <div key={k} className="kv"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <h2>What we fit</h2><ul style={{ paddingLeft: 22 }}>{plan.items.map((i) => <li key={i.label}>{i.label}: {i.quantity}</li>)}</ul>
      <h2>Terms</h2><ol style={{ paddingLeft: 22, display: 'grid', gap: 10 }}><li>EaaS Nexus owns the equipment, and repairs and maintains it at its own cost.</li><li>The customer pays the monthly fee in advance.</li><li>Each month, solar covers the customer&rsquo;s use first. Units left at month end belong to EaaS Nexus and do not carry over.</li><li>Leaving before the lock-in ends has a fee. It falls every month and is zero at the end.</li><li>After the lock-in, the plan carries on month by month at the same fee until either side ends it.</li>{plan.systemKw > 0 && <li>If the system makes less than 99% of the promised output in a contract year, EaaS Nexus takes ₹{plan.shortfallRate} off the bill for each missing unit, up to one month&rsquo;s fee.</li>}<li>The customer&rsquo;s electricity company still bills separately for grid units and fixed charges.</li></ol>
      <p style={{ borderTop: '2px solid var(--ink)', paddingTop: 16 }}>Signed by <strong>{c.signedName}</strong> on {longDate(c.signedAt)}</p><p className="mute small">Demonstration agreement, not reviewed by a lawyer.</p>
    </article>
  );
}
