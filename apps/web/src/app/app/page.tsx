'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { Status } from '@eaas/contract';
import { api, inr, longDate, monthName, nextDays, shortDate, shrink, useApi, type Energy, type Invoice, type Live, type Site } from '@/lib/api';
import { Icon } from '@/ui/icons';
import { Area, Dialog, useAction, useNarrow, Wait } from '@/ui/parts';
import { AskButton, billName, isRunning, systemName, useSite, VisitCard } from '@/ui/site';

export default function Home() {
  const { site } = useSite();
  return isRunning(site) ? <Running /> : site.status === 'ENDED' ? <Ended /> : <Journey />;
}

const HEAD: Record<Status, [string, string]> = {
  ESTIMATED: ['Next, show us the site', 'Two photos and we can book your visit.'], PHOTOS_SENT: ['We are booking your visit', 'We are matching an engineer to the time you picked.'], VISIT_BOOKED: ['Your visit is booked', ''],
  VISIT_DONE: ['We are pricing your plan', 'We build it from what the engineer measured. You get a notification when it is ready.'], PLAN_SENT: ['Your plan is ready', 'See the price, choose your lock-in and ask us anything.'], ACCEPTED: ['Pay your first month', 'We book the installation as soon as it goes through.'],
  PAID: ['You are all set', 'We are booking your installation.'], INSTALLING: ['We are installing your system', 'Each stage shows here as it is finished.'], LIVE: ['', ''], ENDED: ['', ''], CANCELLED: ['This plan was cancelled', 'You can ask us to start again at any time.'],
};
const ORDER: Status[] = ['ESTIMATED', 'PHOTOS_SENT', 'VISIT_BOOKED', 'VISIT_DONE', 'PLAN_SENT', 'ACCEPTED', 'PAID', 'INSTALLING', 'LIVE'];

function Journey() {
  const { site } = useSite();
  const at = ORDER.indexOf(site.status);
  const when = (s: Status) => { const h = site.history.findLast((x) => x.status === s); return h && ORDER.indexOf(s) <= at ? shortDate(h.at) : ''; };
  const visit = site.visits.findLast((v) => v.status === 'booked');
  const install = site.visits.findLast((v) => v.kind === 'install');
  const steps: [string, Status, string][] = [
    ['Details and photos sent', 'PHOTOS_SENT', 'We need the roof and the meter'], ['Site visit done', 'VISIT_DONE', visit?.kind === 'survey' ? longDate(visit.day) : site.visitDay >= nextDays(0, 1)[0] ? `You asked for ${longDate(site.visitDay)}` : 'We will agree a day with you'], ['Plan priced', 'PLAN_SENT', 'After the visit'],
    ['Plan accepted and paid', 'PAID', 'When you are happy with it'], ['Installation started', 'INSTALLING', install ? longDate(install.day) : 'Booked after the first payment'], ['Tested and switched on', 'LIVE', 'When the safety test passes'],
  ];
  const current = steps.findIndex(([, s]) => ORDER.indexOf(s) > at);
  const [title, text] = HEAD[site.status];
  return (
    <div className="wrap row" style={{ gap: '44px 72px', alignItems: 'flex-start' }}>
      <div className="col" style={{ flex: '1.4 1 min(480px, 100%)', gap: 28 }}>
        <div><h1>{title}</h1>{text && <p className="mute" style={{ marginTop: 8, fontSize: 19 }}>{text}</p>}</div>
        {site.status === 'ESTIMATED' && <PhotoAsk site={site} />}
        {site.status === 'PLAN_SENT' && <Link className="b1" href="/app/review">Review my plan</Link>}
        {site.status === 'ACCEPTED' && <Link className="b1" href="/app/bills">Pay {site.contract ? inr(site.contract.fee) : ''}</Link>}
        {site.status === 'CANCELLED' ? <AskButton kind="Change" title="Start again" className="b1" label="Start again" /> : (
          <ol style={{ listStyle: 'none' }}>{steps.map(([t, s, soon], i) => { const done = ORDER.indexOf(s) <= at; const now = i === current; return (
            <li key={t} style={{ display: 'flex', gap: 16, minHeight: 74 }}>
              <div aria-hidden="true" className="col" style={{ alignItems: 'center' }}><span style={{ width: 26, height: 26, borderRadius: '50%', flex: 'none', background: done ? 'var(--teal)' : now ? 'var(--sun)' : 'transparent', border: `3px solid ${done ? 'var(--teal)' : now ? 'var(--sun)' : 'var(--line)'}` }} />{i < 5 && <span style={{ width: 3, flex: 1, background: done ? 'var(--teal)' : 'var(--line)' }} />}</div>
              <p><strong style={{ fontSize: 19, color: done || now ? undefined : 'var(--mute)' }}>{t}</strong><span className="sr">{done ? ', done' : now ? ', next' : ''}</span><br /><span className="mute small">{done ? when(s) : soon}</span>
                {s === 'LIVE' && site.status === 'INSTALLING' && install?.steps.map((x) => <span key={x.name} className="good small" style={{ display: 'block' }}>{x.name}</span>)}</p>
            </li>); })}</ol>
        )}
      </div>
      <aside className="col" style={{ flex: '1 1 min(340px, 100%)', gap: 28 }}>
        {visit && <VisitCard visit={visit} />}
        {site.estimate && at < 4 && <section className="panel soft col" style={{ gap: 6 }}><h2>Your estimate</h2><p style={{ fontSize: 30, fontWeight: 600 }}>{inr(site.estimate.feeLow)} to {inr(site.estimate.feeHigh)}</p><p className="mute">a month for {site.estimate.systemKw} kW solar{site.batteryKwh ? ` and a ${site.batteryKwh} kWh battery` : ''}. The visit confirms the price.</p></section>}
        <section className="col" style={{ gap: 10 }}><h2>Questions?</h2><AskButton kind="Call back" />{!['INSTALLING', 'CANCELLED'].includes(site.status) && <CancelButton site={site} />}</section>
      </aside>
    </div>
  );
}

function CancelButton({ site }: { site: Site }) {
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  return (
    <>
      <button type="button" className="link" onClick={() => setOpen(true)}>Cancel my request</button>
      <Dialog title="Cancel your request?" open={open} onClose={() => setOpen(false)}>
        <p>{site.status === 'PAID' ? 'We stop the installation and refund your first month.' : 'We stop here and any booked visit is called off. It costs you nothing.'}</p>
        <Area label="What made you change your mind?" value={note} onChange={setNote} rows={3} error={act.fields.note} />{act.message}
        <div className="row" style={{ gap: 10 }}><button type="button" className="b1" disabled={act.busy || !note.trim()} onClick={() => act.run(() => api(`/sites/${site.id}/cancel`, 'POST', { note })).then((ok) => ok && setOpen(false))}>Cancel my request</button><button type="button" className="b2" onClick={() => setOpen(false)}>Keep going</button></div>
      </Dialog>
    </>
  );
}

function PhotoAsk({ site }: { site: Site }) {
  const act = useAction();
  const have = new Set(site.photos.map((p) => p.kind));
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="fields">{[['roof', 'The roof', 'From one corner'], ['meter', 'The electricity meter', 'Close enough to read'], ['switchboard', 'The switchboard', 'Cover closed, if you can']].map(([k, t, d]) => (
        <label key={k} className="col" style={{ border: `2px ${have.has(k) ? 'solid var(--teal)' : 'dashed var(--mute)'}`, borderRadius: 22, padding: 20, gap: 6, cursor: 'pointer' }}><Icon name={have.has(k) ? 'check' : 'cam'} size={28} /><strong>{t}</strong><span className="mute small">{have.has(k) ? 'Added' : d}</span>
          <input type="file" className="sr" accept="image/*" disabled={act.busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) act.run(async () => api(`/sites/${site.id}/photos`, 'POST', { kind: k, ...(await shrink(file)) })); }} /></label>))}</div>
      {act.busy && <p role="status" className="mute">Sending your photo…</p>}{act.message}
    </div>
  );
}

const kw = (n: number) => `${n.toFixed(2)} kW`;

function Ended() {
  const { site } = useSite();
  const { data: money } = useApi<{ invoices: Invoice[] }>(`/sites/${site.id}/invoices`);
  const owed = money?.invoices.filter((i) => !i.paidAt) ?? [];
  const contract = site.contract!;
  return (
    <div className="wrap col" style={{ gap: 32 }}>
      <div><h1>Your plan has ended</h1><p className="mute" style={{ marginTop: 8, fontSize: 19 }}>It ended on {longDate(contract.endedAt!)}. Thank you for being with us.</p></div>
      <div className="cols">
        <section className="col" style={{ gap: 12 }}><h2>{owed.length ? 'Left to pay' : 'Nothing to pay'}</h2>{owed.length ? <><div>{owed.map((i) => <Link key={i.id} href={`/app/bills?bill=${i.id}`} className="item"><Icon name="bill" /><span style={{ flex: 1 }}><strong>{billName(i)}</strong><br /><span className="mute small">Due {shortDate(i.dueAt)}</span></span><strong>{inr(i.total)}</strong></Link>)}</div><Link className="b1" href={`/app/bills?bill=${owed.at(-1)!.id}`}>Pay now</Link></> : money && <p>All your bills are settled.</p>}</section>
        <section className="col" style={{ gap: 12 }}><h2>What happens now</h2><ol style={{ paddingLeft: 22, display: 'grid', gap: 10 }}><li>We call you to agree a day to take the equipment away.</li><li>Your home runs on the grid as it did before. Your electricity company bills you for all of it.</li><li>Your agreement, bills and readings stay in this account.</li></ol><Link href="/app/documents" className="tapline" style={{ fontWeight: 600 }}>See my documents</Link></section>
        <section className="col" style={{ gap: 12 }}><h2>Want us back?</h2><p>We can price a new plan for this home or a new one.</p><AskButton kind="Call back" text="I would like to talk about a new plan." /></section>
      </div>
    </div>
  );
}

function Running() {
  const { site, me } = useSite();
  const { data: now, error } = useApi<Live>(`/sites/${site.id}/live`, { refreshInterval: 5000 });
  const { data: energy } = useApi<Energy>(`/sites/${site.id}/energy?period=month`);
  const { data: money } = useApi<{ invoices: Invoice[] }>(`/sites/${site.id}/invoices`);
  if (!now) return <Wait error={error} />;
  const plan = site.plan!;
  const contract = site.contract!;
  const due = money?.invoices.filter((i) => !i.paidAt).at(-1);
  const visit = site.visits.findLast((v) => v.status === 'booked');
  const after = contract.fee + plan.billAfter;
  const saving = plan.billBefore - after;
  const title = now.fault ? 'We found a problem' : !plan.systemKw ? 'Everything is running' : now.solarKw > now.useKw ? 'Your roof is running the house' : now.solarKw > 0.05 ? 'Your roof is helping out' : now.batteryKwh > 0 && now.gridKw < now.useKw / 2 ? 'Your battery is running the house' : 'The grid is running the house';
  const out = now.gridKw < 0;
  const tiles = ([['Your roof', now.solarKw, 'sunt'], ['Your home', now.useKw, 'tint'], [out ? 'To grid' : 'From grid', Math.abs(now.gridKw), 'tealt']] as const).filter(([, , k]) => plan.systemKw || k !== 'sunt');
  return (
    <div className="wrap col" style={{ gap: 36 }}>
      <div className="row between" style={{ alignItems: 'end' }}><div><h1>{title}</h1><p className="mute" style={{ marginTop: 6 }}>{site.address}. Simulated meter, updated every few seconds.</p></div><Link className="b2" href="/app/help">Ask the energy advisor</Link></div>
      {now.fault && <section className="panel sunt row" style={{ gap: 16 }}><Icon name="tool" size={32} /><p style={{ flex: '1 1 300px' }}><strong>{now.fault === 'inverter_off' ? 'The inverter has stopped' : 'The panels are making less than they should'}</strong><br />Our checks spotted this, so you don&rsquo;t need to report it. Your home still has power from the grid.</p><Link className="b1" href="/app/care">See what happens next</Link></section>}
      <div className="row" style={{ gap: '36px 48px', alignItems: 'flex-start' }}>
        <div className="col" style={{ flex: '999 1 min(620px, 100%)', minWidth: 0, gap: 28 }}>
          <section aria-label="Power right now" className="live">{tiles.map(([t, v, c]) => <div key={c} className={c}><p>{t}</p><p>{kw(v)}</p></div>)}</section>
          {now.batterySize > 0 && <p style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Icon name="battery" size={28} /><span style={{ flex: 1, height: 16, borderRadius: 8, background: 'var(--line)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${(now.batteryKwh / now.batterySize) * 100}%`, background: 'var(--teal)' }} /></span><strong>Battery {Math.round((now.batteryKwh / now.batterySize) * 100)}%</strong></p>}
          <DayChart now={now} />
        </div>
        <aside className="col" style={{ flex: '1 1 min(320px, 100%)', gap: 22 }}>
          {due ? <section className="panel blue col" style={{ gap: 6, borderRadius: 28 }}><p>{due.periodStart ? monthName(due.periodStart) : 'First'} bill, due {shortDate(due.dueAt)}</p><p style={{ fontSize: 46, fontWeight: 600, lineHeight: 1.05 }}>{inr(due.total)}</p><p>Autopay is {me.user.prefs.autopay ? 'on' : 'off'}</p><Link className="b1" style={{ marginTop: 10 }} href="/app/bills">Pay now</Link></section>
            : money && <section className="panel tealt"><h2>Nothing to pay</h2><p>All your bills are settled.</p></section>}
          {((visit && !visit.confirmed) || !me.user.prefs.autopay) && <section><h2 style={{ marginBottom: 6 }}>Needs your attention</h2>
            {visit && !visit.confirmed && <Link href="/app/care" className="item"><Icon name="cal" size={26} /><span><strong>Confirm your visit</strong><br />{longDate(visit.day)}</span></Link>}
            {!me.user.prefs.autopay && <Link href="/app/bills#autopay" className="item"><Icon name="bill" size={26} /><span><strong>Turn on autopay</strong><br />So a bill is never missed</span></Link>}</section>}
        </aside>
      </div>
      <div className="cols" style={{ borderTop: '1px solid var(--line)', paddingTop: 32 }}>
        <section className="col" style={{ gap: 12 }}><h2>Your energy cost</h2>{([['Before, per month', plan.billBefore, 'var(--mute)'], ['Now, subscription and grid', after, 'var(--brand)']] as const).map(([t, v, c]) => <div key={t}><div className="between"><span>{t}</span><strong>{inr(v)}</strong></div><div style={{ height: 24, borderRadius: 7, background: c, marginTop: 4, width: `${(v / Math.max(after, plan.billBefore)) * 100}%` }} /></div>)}
          <p className={saving > 0 ? 'good' : ''} style={{ fontWeight: 600 }}>{saving > 0 ? `About ${inr(saving)} less each month` : `About ${inr(-saving)} more each month${plan.batteryKwh ? ', for backup power' : site.services.some((s) => s === 'Cooling' || s === 'EV charging') ? ', for the add-ons' : ''}`}</p><p className="mute small">Expected figures for a typical month.</p></section>
        <section className="col" style={{ gap: 12 }}><h2>Your equipment</h2><p style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Icon name="panel" size={28} /><span><strong>{systemName(plan, site.services)}</strong><br />{now.fault ? 'Needs a visit' : 'Working normally'}</span></p>{energy && <p className="mute">Made {energy.month.made} units so far this month.</p>}<AskButton kind="Problem" /></section>
        {plan.batteryKwh ? <section className="col" style={{ gap: 12 }}><h2>Ready for a power cut</h2><p>Your battery keeps a share of its charge back, so your chosen circuits stay on.</p></section>
          : <section className="col" style={{ gap: 12 }}><h2>Worth considering</h2><p style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Icon name="battery" size={28} /><span><strong>Add a battery</strong><br />You told us about power cuts: {site.profile.powerCuts.toLowerCase()}</span></p><p className="mute">It keeps your lights, fans and fridge on. It adds to your monthly price.</p><Link className="b2" href="/app/plan#add">See your options</Link></section>}
      </div>
    </div>
  );
}

function DayChart({ now }: { now: Live }) {
  const top = Math.max(1, Math.ceil(Math.max(...now.today.solar, ...now.today.use)));
  const y = (v: number) => 230 - (v / top) * 192;
  // A phone gets a taller drawing with bigger labels, not a shrunken wide one.
  const narrow = useNarrow();
  const [W, left, size] = narrow ? [420, 34, 17] : [1000, 40, 19];
  const x = (h: number) => left + (h * (W - left - 12)) / 24;
  const line = (a: number[]) => a.map((v, i) => `${x(i + 0.5).toFixed(0)} ${y(v).toFixed(0)}`).join('L');
  const peak = now.today.solar.indexOf(Math.max(...now.today.solar));
  return (
    <section className="col" style={{ gap: 10 }}>
      <div className="row" style={{ gap: '8px 24px' }}><h2 style={{ marginRight: 'auto' }}>Today, hour by hour{narrow ? ' (kW)' : ''}</h2><div className="row" style={{ gap: '8px 20px' }}><span className="row" style={{ gap: 8 }}><span aria-hidden="true" style={{ width: 22, height: 12, background: 'var(--sun)', borderRadius: 3 }} />Solar</span><span className="row" style={{ gap: 8 }}><span aria-hidden="true" style={{ width: 22, height: 4, background: 'var(--brand)', borderRadius: 3 }} />Your home</span></div></div>
      <svg role="img" aria-label={`Solar peaks at ${Math.max(...now.today.solar).toFixed(1)} kilowatts around ${peak % 12 || 12} ${peak < 12 ? 'am' : 'pm'}. Hours after now are expected values.`} viewBox={`0 0 ${W} 270`} style={{ width: '100%', display: 'block' }}>
        {[0, 0.5, 1].map((f) => <g key={f}><path d={`M${left} ${y(top * f)}H${W - 10}`} stroke="var(--line)" strokeWidth="1.5" /><text x="0" y={y(top * f) + 6} fill="var(--mute)" fontSize={size}>{top * f}{f === 1 && !narrow ? ' kW' : ''}</text></g>)}
        <path d={`M${x(0)} 230L${line(now.today.solar)}L${x(24)} 230z`} fill="var(--sun)" fillOpacity=".85" /><path d={`M${line(now.today.use)}`} fill="none" stroke="var(--brand)" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
        <path d={`M${x(now.hour)} 22V230`} stroke="var(--ink)" strokeWidth="2" strokeDasharray="3 6" /><text x={now.hour > 21 ? x(now.hour) - 8 : x(now.hour) + 8} y="18" textAnchor={now.hour > 21 ? 'end' : 'start'} fill="var(--ink)" fontSize={size} fontWeight="600">Now</text>
        {([[6, '6 am'], [12, 'Noon'], [18, '6 pm']] as const).map(([h, t]) => <text key={t} x={x(h)} y="260" textAnchor="middle" fill="var(--mute)" fontSize={size}>{t}</text>)}
      </svg>
      <p className="mute small">After now, the chart shows what we expect.</p>
    </section>
  );
}
