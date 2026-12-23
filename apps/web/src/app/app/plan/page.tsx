'use client';
import Link from 'next/link';
import { inr, monthYear, shortDate, years } from '@/lib/api';
import { Icon, type IconName } from '@/ui/icons';
import { AskButton, useSite } from '@/ui/site';

const ADD: [IconName, 'Battery' | 'Cooling' | 'EV charging', string][] = [
  ['battery', 'Battery', 'Keeps lights, fans and fridge on in a power cut. It adds to your monthly price.'], ['cool', 'Cooling', 'Swap an old AC for an efficient one, serviced by us.'], ['car', 'EV charging', 'A home charger that prefers your solar hours.'],
];

export default function MyPlan() {
  const { site } = useSite();
  const { contract: c, plan } = site;
  if (!c || !plan) return <div className="wrap col" style={{ gap: 14 }}><h1>My plan</h1><p>{site.status === 'PLAN_SENT' ? 'Your plan is ready to review.' : 'Your plan appears here once we have priced it and you have accepted it.'}</p><Link className="b1" href={site.status === 'PLAN_SENT' ? '/app/review' : '/app'}>{site.status === 'PLAN_SENT' ? 'Review my plan' : 'See where things are'}</Link></div>;
  const start = c.startsAt ? new Date(c.startsAt) : null;
  const done = start ? Math.max(0, Math.min(c.months, Math.floor(((c.endedAt ? +new Date(c.endedAt) : Date.now()) - +start) / (30.44 * 86_400_000)))) : 0;
  const end = start ? new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + c.months, 1, 12)).toISOString() : null;
  const name = [plan.systemKw ? `${plan.systemKw} kW solar` : '', plan.batteryKwh ? `${plan.batteryKwh} kWh battery` : ''].filter(Boolean).join(' and ') || site.services.join(' and ');
  const survey = site.visits.find((v) => v.kind === 'survey' && v.completedAt);
  const install = site.visits.find((v) => v.kind === 'install' && v.completedAt);
  return (
    <div className="wrap col" style={{ gap: 40 }}>
      <section className="col" style={{ gap: 14 }}><h1>{name}, {inr(c.fee)} a month</h1>{end ? <><div role="img" aria-label={`${done} of ${c.months} months completed`} style={{ height: 18, borderRadius: 9, background: 'var(--line)', overflow: 'hidden', marginTop: 6 }}><div style={{ width: `${(done / c.months) * 100}%`, height: '100%', background: 'var(--brand)' }} /></div><div className="between"><span>{done} of {c.months} months done</span><span style={{ textAlign: 'right' }}>{c.endedAt ? `Ended ${shortDate(c.endedAt)}` : `Lock-in ends ${monthYear(end)}`}</span></div></> : <p className="mute">Your {years(c.months)} start the day we switch you on.</p>}</section>
      <div className="cols">
        <section className="col" style={{ gap: 12 }}><h2>What&rsquo;s included</h2>{[...plan.items.filter((i) => !/labour/i.test(i.label)).map((i) => (i.quantity > 1 && !i.label.includes('per kW') ? `${i.quantity} × ${i.label}` : i.label.replace(', per kW', ''))), 'Repairs and replacement parts', 'Cleaning visits', 'Daily remote checks'].map((t) => <p key={t} style={{ display: 'flex', gap: 12 }}><Icon name="check" /><span>{t}</span></p>)}<p className="mute">We own the equipment. Units left at month end are ours and don&rsquo;t carry over.</p></section>
        <section id="changes" className="col" style={{ gap: 12 }}><h2>If life changes</h2><p><strong>Moving home.</strong> Pass the plan to the new owner, or ask us to price moving it.</p><p><strong>Leaving early.</strong> {c.endedAt ? 'This plan has ended.' : c.startsAt && c.exitFee > 0 ? `The fee today is ${inr(c.exitFee)}. It falls every month and reaches zero when your lock-in ends.` : c.startsAt ? 'There is no fee any more.' : 'There is no fee before installation starts.'}</p><p><strong>When it ends.</strong> Renew, or we take the equipment away.</p><AskButton kind="Change" label="Talk to us about a change" /></section>
        <section id="documents" className="col"><h2 style={{ marginBottom: 8 }}>Your documents</h2><Link href="/app/agreement" className="item"><Icon name="doc" /><span style={{ flex: 1 }}>Signed agreement</span><span className="mute small">{shortDate(c.signedAt)}</span></Link>{survey?.completedAt && <div className="item"><Icon name="tool" /><span style={{ flex: 1 }}>Site visit by {survey.engineer}</span><span className="mute small">{shortDate(survey.completedAt)}</span></div>}{install?.completedAt && <div className="item"><Icon name="shield" /><span style={{ flex: 1 }}>Safety test passed</span><span className="mute small">{shortDate(install.completedAt)}</span></div>}</section>
      </div>
      {site.status === 'LIVE' && <section id="add" className="panel sunt col" style={{ gap: 18, padding: 28 }}><h2>Add to your plan</h2><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(280px,100%),1fr))', gap: 28 }}>{ADD.filter(([, s]) => !site.services.includes(s)).map(([i, s, d]) => <div key={s} className="col" style={{ gap: 8 }}><Icon name={i} size={34} /><strong style={{ fontSize: 21 }}>{s}</strong><p>{d}</p><AskButton kind="Add-on" title={`Add ${s === 'EV charging' ? s : s.toLowerCase()}`} label="Get a price" text={`I would like a price for ${s === 'EV charging' ? s : s.toLowerCase()}.`} /></div>)}</div></section>}
    </div>
  );
}
