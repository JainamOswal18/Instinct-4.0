'use client';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { SLOTS, STATUS_LABEL } from '@eaas/contract';
import { api, inr, longDate, nextDays, shortDate, time, useApi, years, type Invoice, type Live, type Site, type Ticket } from '@/lib/api';
import { Area, Chips, Dialog, useAction, Wait } from '@/ui/parts';
import { Thread } from '@/ui/Thread';
import { DealDesk } from './DealDesk';

export default function OpsSite() {
  const { id } = useParams<{ id: string }>()!;
  const { data: site, error } = useApi<Site>(`/sites/${id}`, { refreshInterval: 15_000 });
  if (!site) return <Wait error={error} />;
  return site.status === 'VISIT_DONE' ? <div className="col" style={{ gap: 48 }}><DealDesk site={site} /><Overview site={site} under /></div> : <Overview key={site.id} site={site} />;
}

/** Everything about a home. Under the deal desk it leaves out the name and price, which are already above. */
function Overview({ site, under }: { site: Site; under?: boolean }) {
  const router = useRouter();
  const [waive, setWaive] = useState(false);
  const act = useAction();
  const { data: all } = useApi<{ tickets: Ticket[] }>('/tickets', { refreshInterval: 15_000 });
  const { data: now } = useApi<Live>(site.status === 'LIVE' ? `/sites/${site.id}/live` : null, { refreshInterval: 5000 });
  const { data: bills } = useApi<{ invoices: Invoice[] }>(site.contract ? `/sites/${site.id}/invoices` : null);
  const [asking, setAsking] = useState<'cancel' | 'end' | null>(null);
  const [note, setNote] = useState('');
  const visit = site.visits.findLast((v) => v.status === 'booked');
  const survey = site.visits.findLast((v) => v.survey)?.survey;
  const canBook = ['ESTIMATED', 'PHOTOS_SENT', 'VISIT_BOOKED', 'PAID', 'INSTALLING', 'LIVE'].includes(site.status);
  const early = ['ESTIMATED', 'PHOTOS_SENT', 'VISIT_BOOKED', 'VISIT_DONE', 'PLAN_SENT', 'ACCEPTED', 'PAID', 'INSTALLING'].includes(site.status);
  const over = site.status === 'CANCELLED' || site.status === 'ENDED';
  const tickets = all?.tickets.filter((t) => t.siteId === site.id) ?? [];
  const p = site.profile;
  const flags = [p.owner !== 'Yes' && `Ownership: ${p.owner.toLowerCase()}. Get the owners’ consent.`, p.roofAccess !== 'Only us' && 'Roof is shared or unclear.', p.existingSolar === 'Yes' && 'Already has solar.', p.unpaidBills === 'Yes' && 'Has unpaid electricity bills.', p.nameOnBill.trim().toLowerCase() !== site.customer.name.trim().toLowerCase() && `Bill is in another name: ${p.nameOnBill}.`].filter(Boolean) as string[];
  return (
    <div className="col" style={{ gap: 32 }}>
      {under ? <h2 style={{ borderTop: '1px solid var(--line)', paddingTop: 28 }}>About this home</h2> : <div className="row" style={{ gap: 12, alignItems: 'flex-end' }}><div style={{ marginRight: 'auto' }}><h1>{site.customer.name}</h1><p className="mute" style={{ marginTop: 6 }}>{site.address}, {site.pin}. {site.customer.phone}. Speaks {site.customer.language}.</p></div><span className={`pill${site.status === 'LIVE' ? ' ok' : ' wait'}`}>{STATUS_LABEL[site.status]}</span></div>}
      <div className="row" style={{ gap: '40px 56px', alignItems: 'flex-start' }}>
        <div className="col" style={{ flex: '3 1 min(480px, 100%)', minWidth: 0, gap: 32 }}>
          {flags.length > 0 && early && <section className="panel sunt"><h2>Check before going further</h2><ul style={{ paddingLeft: 20, marginTop: 8 }}>{flags.map((f) => <li key={f}>{f}</li>)}</ul></section>}
          {canBook && <Booking site={site} current={visit} />}
          {now && <section className="col" style={{ gap: 12 }}><h2>Right now</h2><div className="live">{([['Roof', now.solarKw, 'sunt'], ['Home', now.useKw, 'tint'], [now.gridKw < 0 ? 'To grid' : 'From grid', Math.abs(now.gridKw), 'tealt']] as const).map(([t, v, c]) => <div key={c} className={c}><p>{t}</p><p>{v.toFixed(2)} kW</p></div>)}</div>
            <div className="panel soft col" style={{ gap: 10 }}><strong>Simulated meter</strong><p className="small">For demonstrations. A fault here opens a request and tells the customer, as a real one would.</p><div className="row" style={{ gap: 10 }}>{site.fault ? <button type="button" className="b2" disabled={act.busy} onClick={() => act.run(() => api(`/sites/${site.id}/fault`, 'DELETE'))}>Clear the fault</button> : <><button type="button" className="b2" disabled={act.busy} onClick={() => act.run(() => api(`/sites/${site.id}/fault`, 'POST', { kind: 'inverter_off' }))}>Stop the inverter</button><button type="button" className="b2" disabled={act.busy} onClick={() => act.run(() => api(`/sites/${site.id}/fault`, 'POST', { kind: 'panels_dirty' }))}>Make the panels dusty</button></>}</div></div></section>}
          {tickets.length > 0 && <section><h2>Requests</h2>{tickets.map((t) => <Thread key={t.id} ticket={t} staff />)}</section>}
          {bills && <section><h2 style={{ marginBottom: 6 }}>Bills</h2><div className="scroll"><table><tbody>{bills.invoices.map((b) => <tr key={b.id}><th scope="row">Bill {String(b.number).padStart(4, '0')}</th><td>{b.paidAt ? `Paid ${shortDate(b.paidAt)}, ${b.method}` : `Due ${shortDate(b.dueAt)}`}</td><td className="n">{inr(b.total)}</td></tr>)}</tbody></table></div></section>}
          <section><h2 style={{ marginBottom: 10 }}>Photos</h2>{site.photos.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 12 }}>{site.photos.map((x) => <a key={x.id} href={`/v1/photos/${x.id}`} target="_blank" rel="noreferrer" style={{ color: 'var(--ink)', textDecoration: 'none' }}><img src={`/v1/photos/${x.id}`} alt={`${x.kind}, ${shortDate(x.at)}`} loading="lazy" style={{ width: '100%', height: 110, objectFit: 'cover', borderRadius: 16, background: 'var(--line)', display: 'block' }} /><span className="small" style={{ textTransform: 'capitalize' }}>{x.kind}</span></a>)}</div> : <p className="mute">None yet.</p>}</section>
        </div>
        <aside className="col" style={{ flex: '2 1 min(340px, 100%)', gap: 32 }}>
          {site.contract && <section className="panel blue"><p>{site.contract.months / 12}-year plan</p><p style={{ fontSize: 42, fontWeight: 600, lineHeight: 1.1 }}>{inr(site.contract.fee)}</p><p>a month with GST. {site.contract.startsAt && !site.contract.endedAt ? `Leaving today costs ${inr(site.contract.exitFee)}.` : ''}</p></section>}
          {site.status === 'PLAN_SENT' && site.plan && <section className="panel tint col" style={{ gap: 8 }}><h2>Plan sent {shortDate(site.plan.sentAt)}</h2><p>{inr(site.plan.options.find((o) => o.months === site.plan!.lockInMonths)?.fee ?? 0)} a month suggested, for {years(site.plan.lockInMonths)}.</p><button type="button" className="b2" disabled={act.busy} style={{ borderColor: 'var(--mute)' }} onClick={() => act.run(() => api(`/sites/${site.id}/change`, 'POST', { note: 'Taken back to change the price' }))}>Take back and edit</button></section>}
          <section><h2 style={{ marginBottom: 4 }}>Home details</h2><dl>{([['Wants', site.services.join(', ')], ['Uses', `${site.monthlyUnits} units a month`], ['Electricity company', p.discom], ['Consumer number', p.consumerNumber], ['Name on bill', p.nameOnBill], ['Sanctioned load', `${p.sanctionedLoadKw} kW, ${p.phase.toLowerCase()}`], ['Home', p.homeType], ['Home in the day', p.homeInDay], ['ACs', p.acs], ['Power cuts', p.powerCuts], ['Planned', p.planned.join(', ') || 'Nothing given'], ['Cares about', p.goal]] as [string, string][]).map(([k, v]) => <div key={k} className="kv"><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
          {survey && !under && <section className="panel soft col" style={{ gap: 8 }}><h2>Engineer&rsquo;s notes</h2><p>{survey.notes}</p><p className="mute small">{survey.roofLengthM} × {survey.roofWidthM} m {survey.roofType.toLowerCase()} roof, room for {survey.space} panels. Wiring: {survey.wiring.toLowerCase()}.</p></section>}
          <section><h2 style={{ marginBottom: 8 }}>History</h2><ol style={{ listStyle: 'none' }}>{site.history.toReversed().map((h, i) => <li key={i} style={{ padding: '9px 0', borderBottom: '1px solid var(--line)' }}><strong>{STATUS_LABEL[h.status]}</strong><br /><span className="mute small">{shortDate(h.at)} {time(h.at)}{h.by ? `, ${h.by}` : ''}{h.note ? `. ${h.note}` : ''}</span></li>)}</ol></section>
          {over && <section className="panel tint col" style={{ gap: 10 }}><h2>Start again</h2><p>Goes back to booking a visit, with the same details and photos. {site.contract ? 'Anything already paid stays on record here.' : ''}</p><button type="button" className="b1" disabled={act.busy} onClick={() => act.run(async () => { const { siteId } = await api<{ siteId: string }>(`/sites/${site.id}/restart`, 'POST'); if (siteId !== site.id) router.push(`/ops/sites/${siteId}`); })}>Start this home again</button></section>}
          {(early || site.status === 'LIVE') && <button type="button" className="b2 bad" onClick={() => { setAsking(site.status === 'LIVE' ? 'end' : 'cancel'); setNote(''); setWaive(false); }}>{site.status === 'LIVE' ? 'End this plan' : 'Cancel this home'}</button>}{act.message}
        </aside>
      </div>
      <Dialog title={asking === 'end' ? 'End this plan?' : 'Cancel this home?'} open={Boolean(asking)} onClose={() => setAsking(null)}><p>{asking === 'end' ? `This cannot be undone.${site.contract?.exitFee && !waive ? ` The customer gets a last bill of ${inr(site.contract.exitFee)}.` : ''}` : site.status === 'INSTALLING' ? 'Work has started. Anything on the roof has to be taken down, and the first month refunded.' : site.status === 'PAID' ? 'The first month has been paid and will need a refund.' : 'The customer is told, with your reason. You can start this home again later.'}</p>{asking === 'end' && Boolean(site.contract?.exitFee) && <label className="check" style={{ alignItems: 'center', minHeight: 48 }}><input type="checkbox" checked={waive} onChange={(e) => setWaive(e.target.checked)} /><span>No exit fee. The new owner has signed, or we agreed to waive it.</span></label>}<Area label="Reason" value={note} onChange={setNote} error={act.fields.note} />{act.message}<button type="button" className="b1" disabled={act.busy || !note.trim()} onClick={() => act.run(() => api(`/sites/${site.id}/${asking}`, 'POST', asking === 'end' ? { note, waiveFee: waive } : { note })).then((ok) => ok && setAsking(null))}>{asking === 'end' ? 'End the plan' : 'Cancel the home'}</button></Dialog>
    </div>
  );
}

function Booking({ site, current }: { site: Site; current?: Site['visits'][number] }) {
  const act = useAction();
  const { data } = useApi<{ engineers: { id: string; name: string; booked: number }[] }>('/ops/engineers');
  const wanted = site.status === 'ESTIMATED' || site.status === 'PHOTOS_SENT';
  const days = nextDays(0, 8);
  const [open, setOpen] = useState(!current && site.status !== 'LIVE');
  const [day, setDay] = useState(wanted && days.includes(site.visitDay) ? site.visitDay : '');
  const [slot, setSlot] = useState<string>(wanted ? site.visitSlot : SLOTS[0]);
  const [who, setWho] = useState('');
  const what = site.status === 'LIVE' ? 'service visit' : ['PAID', 'INSTALLING'].includes(site.status) ? 'installation' : 'site visit';
  return (
    <section className="panel tint col" style={{ gap: 16 }}>
      {current && <div><h2>{longDate(current.day)}</h2><p>{current.slot}, {current.engineer}. {current.confirmed ? 'The customer confirmed.' : 'Not confirmed yet.'}</p>{current.kind === 'install' && current.steps.length > 0 && <p className="good">{current.steps.length} of 5 stages done. Latest: {current.steps.at(-1)!.name.toLowerCase()}</p>}</div>}
      {!open ? <button type="button" className="b2" style={{ borderColor: 'var(--mute)' }} onClick={() => setOpen(true)}>{current ? 'Change this visit' : `Book a ${what}`}</button> : <>
        <div><h2>{current ? 'Change the visit' : `Book ${what === 'installation' ? 'the' : 'a'} ${what}`}</h2>{wanted && <p>{days.includes(site.visitDay) ? `They asked for ${longDate(site.visitDay)}. ${site.visitSlot}.` : 'The day they asked for has passed or is too far ahead. Agree a new one by phone.'}</p>}</div>
        <Chips label="Day" options={days} value={day} show={(d) => longDate(d).replace(/(\w{3})\w*,? (\d+) (\w{3})\w*/, '$1 $2 $3')} onPick={setDay} error={act.fields.day} /><Chips label="Time" options={SLOTS} value={slot} onPick={setSlot} /><Chips label="Engineer" options={data?.engineers.map((e) => e.id) ?? []} value={who} show={(id) => { const e = data!.engineers.find((x) => x.id === id)!; return `${e.name}, ${e.booked} booked`; }} onPick={setWho} error={act.fields.engineerId} />
        {act.message}<button type="button" className="b1" disabled={act.busy || !day || !who} onClick={() => act.run(() => api(`/sites/${site.id}/visit`, 'POST', { engineerId: who, day, slot })).then((ok) => ok && setOpen(false))}>{act.busy ? 'Saving…' : 'Book it'}</button></>}
    </section>
  );
}
