'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, inr, shortDate, years } from '@/lib/api';
import { Area, Dialog, Field, useAction } from '@/ui/parts';
import { useSite } from '@/ui/site';

export default function Review() {
  const { site } = useSite();
  const router = useRouter();
  const act = useAction();
  const change = useAction();
  const plan = site.plan;
  const [picked, setPicked] = useState<number | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [name, setName] = useState('');
  const [pan, setPan] = useState('');
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  if (site.status !== 'PLAN_SENT' || !plan) return <div className="wrap col" style={{ gap: 14 }}><h1>{site.contract ? 'You accepted this plan' : 'No plan to review right now'}</h1><p>{site.contract ? `Signed on ${shortDate(site.contract.signedAt)}. Your price and terms are under My plan.` : site.status === 'VISIT_DONE' ? 'We are working on your price. You get a notification when it is ready.' : 'Your plan appears here after the site visit.'}</p><Link className="b1" href={site.contract ? '/app/plan' : '/app'}>{site.contract ? 'See my plan' : 'See where things are'}</Link></div>;
  const months = picked ?? plan.lockInMonths;
  const o = plan.options.find((x) => x.months === months) ?? plan.options[0];
  const visit = site.visits.findLast((v) => v.kind === 'survey' && v.completedAt);
  const total = o.fee + plan.billAfter;
  return (
    <>
      <section className="tint"><div className="row" style={{ maxWidth: 1160, margin: '0 auto', padding: 'clamp(26px,4vw,48px) clamp(18px,3vw,24px)', gap: '32px 64px' }}>
        <div className="col" style={{ flex: '1 1 min(420px, 100%)', gap: 14 }}><h1 style={{ fontSize: 'clamp(34px,4vw,52px)' }}>Your plan is ready</h1><p style={{ fontSize: 20 }}>{visit?.completedAt ? `Built from ${visit.engineer.split(' ')[0]}'s visit on ${shortDate(visit.completedAt)}. ` : ''}{plan.message}</p></div>
        <div style={{ flex: '1 1 min(380px, 100%)' }}><p aria-live="polite" style={{ fontSize: 'clamp(54px,7vw,88px)', fontWeight: 600, lineHeight: 1, letterSpacing: '-.02em' }}>{inr(o.fee)}</p><p style={{ fontSize: 20, marginTop: 8 }}>a month including GST, for {years(o.months)}</p></div>
      </div></section>
      <div style={{ maxWidth: 1160, margin: '0 auto', padding: 'clamp(26px,4vw,48px) clamp(18px,3vw,24px)', display: 'flex', flexWrap: 'wrap', gap: '48px 72px' }}>
        <div className="col" style={{ flex: '1 1 min(520px, 100%)', minWidth: 0, gap: 36 }}>
          <section className="col" style={{ gap: 14 }}><h2 style={{ fontSize: 28 }}>Choose your lock-in</h2><p className="mute">Longer costs less each month.</p><div role="group" aria-label="Lock-in" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))', gap: 10 }}>{plan.options.map((x) => <button key={x.months} type="button" className="chip" aria-pressed={x.months === o.months} style={{ minHeight: 76, borderRadius: 18, textAlign: 'left', padding: '10px 16px' }} onClick={() => setPicked(x.months)}><strong style={{ display: 'block', fontSize: 20 }}>{years(x.months)}</strong>{inr(x.fee)}</button>)}</div></section>
          <section className="col" style={{ gap: 12 }}><h2 style={{ fontSize: 28 }}>Your monthly energy cost</h2>
            <table><thead><tr><th scope="col"><span className="sr">Cost</span></th><th scope="col" className="n">Today</th><th scope="col" className="n">With this plan</th></tr></thead><tbody><tr><th scope="row">{site.profile.discom} bill</th><td className="n">{inr(plan.billBefore)}</td><td className="n">{inr(plan.billAfter)}</td></tr><tr><th scope="row">EaaS Nexus subscription</th><td className="n">₹0</td><td className="n">{inr(o.fee)}</td></tr></tbody><tfoot><tr><th scope="row">Total</th><td className="n">{inr(plan.billBefore)}</td><td className="n">{inr(total)}</td></tr></tfoot></table>
            <p style={{ fontSize: 21, fontWeight: 600, color: o.saving > 0 ? 'var(--teal)' : undefined }}>{o.saving > 0 ? `You keep about ${inr(o.saving)} more each month` : `You pay about ${inr(-o.saving)} more each month${plan.batteryKwh ? ', for backup power' : plan.systemKw ? '' : ', for the add-ons'}`}</p><p className="mute small">Based on {site.monthlyUnits} units a month at MSEDCL&rsquo;s 2026-27 home rates. This changes if your use or the rates change.</p></section>
          <section className="col" style={{ gap: 4 }}><h2 style={{ fontSize: 28, marginBottom: 6 }}>What we fit</h2>{plan.items.map((i) => <div key={i.label} className="kv"><span>{i.label}</span><strong>{i.quantity}</strong></div>)}</section>
        </div>
        <aside className="col" style={{ flex: '1 1 min(340px, 100%)', gap: 28 }}>
          <section className="col" style={{ gap: 10 }}><h2 style={{ fontSize: 28 }}>If you leave early</h2><p>{o.exitAfter24 > 0 ? <>After 2 years, the fee would be <strong>{inr(o.exitAfter24)}</strong>. It falls every month and is zero once your lock-in ends.</> : 'There is no fee after 2 years.'}</p></section>
          <section className="col" style={{ gap: 10 }}><h2 style={{ fontSize: 28 }}>Who owns what</h2><p>We own the equipment and look after it. Each month, solar covers your use first. Any units left at month end are ours, and don&rsquo;t carry over to the next month.</p></section>
          {plan.systemKw > 0 && <section className="col" style={{ gap: 10 }}><h2 style={{ fontSize: 28 }}>Our output promise</h2><p>We promise {plan.promisedUnits.toLocaleString('en-IN')} units a year. An average year should make about {(plan.systemKw * 1440).toLocaleString('en-IN')}. If your roof makes less than 99% of what we promised, we take ₹{plan.shortfallRate} off your bill for each missing unit, up to one month&rsquo;s fee.</p></section>}
          <form className="col" style={{ gap: 16, borderTop: '2px solid var(--ink)', paddingTop: 20 }} onSubmit={(e) => { e.preventDefault(); act.run(() => api(`/sites/${site.id}/accept`, 'POST', { planId: plan.id, lockInMonths: o.months, signedName: name, pan, agreed })).then((ok) => ok && router.push('/app/bills')); }}>
            <h2 style={{ fontSize: 28 }}>Sign your agreement</h2><Field label="Your full name, as a signature" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={act.fields.signedName} /><Field label="PAN" autoCapitalize="characters" autoComplete="off" hint="For the agreement. We keep only the last four characters." value={pan} onChange={(e) => setPan(e.target.value)} error={act.fields.pan} />
            <label className="check"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>I have read this page, including the early exit fee, and I agree to it</span></label>{act.message}
            <button className="b1" disabled={!agreed || act.busy}>{act.busy ? 'Signing…' : `Accept and pay ${inr(o.fee)}`}</button><button type="button" className="b2" onClick={() => setAsking(true)}>Ask for a change</button>
          </form>
        </aside>
      </div>
      <Dialog title="Ask for a change" open={asking} onClose={() => setAsking(false)}><Area label="What would you like to change?" value={note} onChange={setNote} error={change.fields.note} />{change.message}<button type="button" className="b1" disabled={change.busy} onClick={() => change.run(() => api(`/sites/${site.id}/change`, 'POST', { note })).then((ok) => ok && router.push('/app'))}>Send to the team</button></Dialog>
    </>
  );
}
