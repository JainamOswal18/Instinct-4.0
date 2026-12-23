'use client';
import { useEffect, useState } from 'react';
import type { PlanRequest } from '@eaas/contract';
import { standardItems } from '@eaas/pricing';
import { api, ApiFail, inr, longDate, years, type Draft, type Maths, type Site } from '@/lib/api';
import { Area, Chips, useAction, Wait } from '@/ui/parts';

interface Quoted { maths: Maths; grid: { without: { evening: number; exported: number }; chosen: { evening: number; exported: number } } }
const BATTERIES = [0, 5, 10] as const;

export function DealDesk({ site }: { site: Site }) {
  // Always read fresh when opened, then left alone, so a refresh never overwrites what someone is typing.
  const [first, setFirst] = useState<Draft | null>(null);
  const [error, setError] = useState<ApiFail>();
  useEffect(() => { let gone = false; api<Draft>(`/sites/${site.id}/plan`).then((d) => { if (!gone) setFirst(d); }).catch((e: ApiFail) => { if (!gone) setError(e); }); return () => { gone = true; }; }, [site.id]);
  return first ? <Desk site={site} draft={first} /> : <Wait error={error} />;
}

function Desk({ site, draft }: { site: Site; draft: Draft }) {
  const act = useAction();
  const [r, setR] = useState<PlanRequest>(draft.request);
  const [q, setQ] = useState<Quoted | null>(null);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!r.items.length) { setQ(null); setProblem('Choose at least one thing to fit.'); return; }
    let stale = false;
    const timer = setTimeout(() => {
      api<Quoted>(`/sites/${site.id}/quote`, 'POST', r).then((x) => { if (!stale) { setQ(x); setProblem(''); } }).catch((e: ApiFail) => { if (!stale) setProblem(e.message); });
    }, 120);
    return () => { stale = true; clearTimeout(timer); };
  }, [r, site.id]);
  const set = (change: Partial<PlanRequest>) => { setR((old) => ({ ...old, ...change })); setSaved(false); };
  const has = (sku: string) => r.items.some((i) => i.sku === sku);
  const battery = has('BAT-10') ? 10 : has('BAT-5') ? 5 : 0;
  /** Rebuilds the standard list when the size or services change. */
  const rebuild = (kw: number, bat: number, cooling: boolean, ev: boolean) => set({ systemKw: kw, ...(kw ? {} : { subsidy: 0 }), items: standardItems({ solarKw: kw, batteryKwh: bat, cooling, ev }).map(({ sku, quantity }) => ({ sku, quantity })) });
  const build = (c: { kw?: number; bat?: number; cooling?: boolean; ev?: boolean }) => rebuild(c.kw ?? r.systemKw, c.bat ?? battery, c.cooling ?? has('AC-15'), c.ev ?? has('EV-7'));
  const lastChange = site.history.findLast((h) => h.status === 'VISIT_DONE');
  const m = q?.maths;
  const quote = m?.quotes[r.lockInMonths];
  const save = (send: boolean) => act.run(() => api(`/sites/${site.id}/plan${send ? '/send' : ''}`, send ? 'POST' : 'PUT', r)).then((ok) => setSaved(ok && !send));
  const v = draft.visit;
  const space = v ? Math.floor(v.space / 2) : 10;
  return (
    <div className="col" style={{ gap: 20 }}>
      <div className="row" style={{ gap: 12, alignItems: 'flex-end' }}><div style={{ marginRight: 'auto' }}><h1>Price the plan for {site.customer.name}</h1><p className="mute" style={{ marginTop: 6 }}>{site.address}. {v ? `Site visit by ${v.engineer}, ${longDate(v.day)}.` : ''}</p></div><button type="button" className="b2 hide-s" disabled={act.busy || !m || Boolean(problem)} onClick={() => save(false)}>{saved ? 'Draft saved' : 'Save draft'}</button><button type="button" className="b1 hide-s" disabled={act.busy || !quote || Boolean(problem)} onClick={() => save(true)}>Send to customer</button></div>
      {act.message}{problem && <p role="alert" className="panel badt bad" style={{ padding: '14px 18px', fontWeight: 600 }}>{problem}</p>}
      {lastChange?.note && <p className="panel sunt" style={{ padding: '14px 18px' }}>{lastChange.by === site.customer.name ? <><strong>{site.customer.name} asked for a change:</strong> {lastChange.note}</> : lastChange.note}</p>}
      <div className="row" style={{ gap: '36px 44px', alignItems: 'flex-start' }}>
        <div className="col" style={{ flex: '3 1 min(480px, 100%)', minWidth: 0, gap: 28 }}>
          <section className="col" style={{ gap: 14 }}><h2>What we fit</h2>
            <Chips label="Solar size" hint={v ? `The roof has room for ${v.space} panels. The connection allows ${site.profile.sanctionedLoadKw} kW.` : undefined} options={[...new Set([0, 1, 2, 3, 4, 5, 6, 8, 10, draft.request.systemKw, r.systemKw])].filter((k) => k === r.systemKw || k <= Math.min(space, site.profile.sanctionedLoadKw)).sort((a, b) => a - b)} value={r.systemKw} show={(k) => (k ? `${k} kW` : 'None')} onPick={(kw) => build({ kw })} />
            <div className="chips" role="group" aria-label="Add-ons"><button type="button" className="chip" aria-pressed={has('AC-15')} onClick={() => build({ cooling: !has('AC-15') })}>Cooling</button><button type="button" className="chip" aria-pressed={has('EV-7')} onClick={() => build({ ev: !has('EV-7') })}>EV charging</button></div>
          </section>
          <section><h2 style={{ marginBottom: 8 }}>Equipment and labour</h2><div className="scroll"><table className="stack" style={{ minWidth: 460 }}><thead><tr><th scope="col">Item</th><th scope="col" className="n">Quantity</th><th scope="col" className="n">Unit cost</th><th scope="col" className="n">Cost</th></tr></thead><tbody>{m?.items.map((i) => <tr key={i.sku}><th scope="row">{i.label}</th><td className="n hide-s">{i.quantity}</td><td className="n mute" style={{ gridArea: '2 / 1', justifySelf: 'start' }}><span className="only-s">{i.quantity} ×&nbsp;{inr(i.unitCost)}</span><span className="hide-s">{inr(i.unitCost)}</span></td><td className="n" style={{ gridArea: '1 / 2' }}>{inr(i.quantity * i.unitCost)}</td></tr>)}</tbody><tfoot><tr><th scope="row" colSpan={3}>Total</th><td className="n">{quote && inr(quote.equipmentCost)}</td></tr></tfoot></table></div>
            <label className="check" style={{ minHeight: 52, alignItems: 'center', marginTop: 8 }}><input type="checkbox" checked={r.subsidy > 0} disabled={!r.systemKw} onChange={(e) => set(e.target.checked ? { subsidy: 78_000, lockInMonths: Math.max(60, r.lockInMonths), offeredMonths: r.offeredMonths.filter((x) => x >= 60).length ? r.offeredMonths.filter((x) => x >= 60) : [60] } : { subsidy: 0 })} /><span>Government support approved, ₹78,000 off our cost. Needs a term of 5 years or more.</span></label></section>
          <section className="col" style={{ gap: 16, borderTop: '1px solid var(--line)', paddingTop: 22 }}><h2>Battery</h2><Chips label="Size" options={BATTERIES} value={battery} show={(b) => (b ? `${b} kWh` : 'None')} onPick={(bat) => build({ bat })} />{battery > 0 && <Chips label="Kept charged for power cuts" hint="The rest is used every evening." options={[0.3, 0.5] as const} value={r.batteryReserve} show={(x) => `${x * 100}%`} onPick={(x) => set({ batteryReserve: x })} />}
            {q && r.systemKw > 0 && <div className="panel soft" style={{ padding: '18px 20px' }}><strong>What the grid sees</strong><p>{battery ? `On a sunny day, evening demand from 6 to 11 pm falls from ${q.grid.without.evening} units to ${q.grid.chosen.evening}, and midday export from ${q.grid.without.exported} units to ${q.grid.chosen.exported}.` : `On a sunny day this home sends out ${q.grid.without.exported} units around midday and draws ${q.grid.without.evening} units from 6 to 11 pm.`}</p></div>}</section>
          {v && <section className="panel soft col" style={{ gap: 10 }}><h2>From the engineer&rsquo;s visit</h2><p>{v.notes}</p><p className="mute small">{v.roofLengthM} × {v.roofWidthM} m {v.roofType.toLowerCase()} roof, shade: {v.shade.toLowerCase()}. Wiring: {v.wiring.toLowerCase()}. Earthing {v.earthing ? 'present' : 'missing'}. {site.photos.length} photos.</p>{v.wiring !== 'Good' && <p className="bad" style={{ fontWeight: 600 }}>The wiring needs work first. It is not in this price.</p>}</section>}
          <Area label="Message to the customer" value={r.message} onChange={(message) => set({ message })} rows={3} />
        </div>
        <section aria-label="Deal" className="col" style={{ flex: '2 1 min(380px, 100%)', minWidth: 0, gap: 22 }}>
          <div><label htmlFor="lock" className="between" style={{ alignItems: 'baseline', fontWeight: 600, fontSize: 20 }}>Lock-in<span style={{ fontSize: 30 }}>{r.lockInMonths / 12} years</span></label><input id="lock" type="range" min={24} max={120} step={6} value={r.lockInMonths} onChange={(e) => { const n = +e.target.value; set({ lockInMonths: n, subsidy: n < 60 ? 0 : r.subsidy }); }} /><div className="between mute small"><span>2 years</span><span>10 years</span></div></div>
          <Chips label="Other lock-ins the customer can pick" options={[24, 36, 48, 60, 72, 84].filter((x) => !r.subsidy || x >= 60)} value={r.offeredMonths} show={(x) => String(x / 12)} onPick={(x) => { const next = r.offeredMonths.includes(x) ? r.offeredMonths.filter((y) => y !== x) : [...r.offeredMonths, x]; if (next.length) set({ offeredMonths: next.sort((a, b) => a - b) }); }} />
          {quote && m && <>
            <div className="panel blue" aria-live="polite"><p>Monthly price, with GST</p><p style={{ fontSize: 'clamp(46px,6vw,60px)', fontWeight: 600, lineHeight: 1.05 }}>{inr(quote.monthlyFee)}</p><p>{inr(quote.baseFee)} plus {inr(quote.gst)} GST</p></div>
            <div className={quote.customerSaves ? 'panel tealt' : 'panel badt'} style={{ padding: '18px 20px', color: quote.customerSaves ? 'var(--teal)' : 'var(--bad)' }}><p style={{ fontWeight: 600, fontSize: 20 }}>{quote.customerSaves ? `Customer saves ${inr(quote.monthlySaving)} a month` : `Customer would pay ${inr(-quote.monthlySaving)} more a month`}</p><p>{quote.customerSaves ? `Their electricity bill drops by ${inr(quote.gridCostAvoided)}.` : battery ? 'The extra pays for backup power. Make sure they know.' : !r.systemKw || has('AC-15') || has('EV-7') ? 'Add-ons cost more than solar saves. Make sure they know.' : 'Try a longer lock-in.'}</p></div>
            <Payback quote={quote} upkeep={(quote.equipmentCost * m.policy.annualUpkeepRate) / 12 + m.policy.monthlyServiceCost} />
            <p style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>If they leave after 2 years: <strong>{inr(quote.exitAfter24)}</strong>. We could reuse the equipment elsewhere for about {inr(quote.redeployValueAtEnd)} at the end of the lock-in. We would promise {m.promisedUnits.toLocaleString('en-IN')} units a year.</p>
          </>}
        </section>
      </div>
      <div className="actbar only-s">{quote && <p style={{ lineHeight: 1.2, marginRight: 'auto' }}><strong style={{ fontSize: 21 }}>{inr(quote.monthlyFee)}</strong><br /><span className={`small ${quote.customerSaves ? 'good' : 'bad'}`}>{quote.customerSaves ? 'Saves' : 'Costs'} {inr(Math.abs(quote.monthlySaving))}</span></p>}<button type="button" className="b2" disabled={act.busy || !m || Boolean(problem)} onClick={() => save(false)}>{saved ? 'Saved' : 'Save'}</button><button type="button" className="b1" style={{ flex: 'none' }} disabled={act.busy || !quote || Boolean(problem)} onClick={() => save(true)}>Send</button></div>
    </div>
  );
}

function Payback({ quote: k, upkeep }: { quote: Maths['quotes'][string]; upkeep: number }) {
  const end = (k.baseFee - upkeep) * k.lockInMonths - k.netCost;
  const high = Math.max(end, 20_000);
  const y = (v: number) => Math.round(20 + ((high - v) / (high + k.netCost)) * 170);
  const text = k.paybackMonth ? `Fees repay the equipment in month ${k.paybackMonth} of ${k.lockInMonths}.` : `Fees alone do not repay the equipment within ${years(k.lockInMonths)}. This deal relies on reusing it.`;
  return <div><h2 style={{ fontSize: 22, marginBottom: 6 }}>How we get our money back</h2><svg role="img" aria-label={text} viewBox="0 0 440 210" style={{ width: '100%', display: 'block' }}><path d={`M10 ${y(0)}H430`} stroke="var(--mute)" strokeWidth="2" /><path d={`M10 ${y(-k.netCost)}L430 ${y(end)}`} fill="none" stroke="var(--brand)" strokeWidth="5" /><circle cx="430" cy={y(end)} r="8" fill="var(--sun)" stroke="var(--ink)" strokeWidth="2" /><text x="12" y={y(0) - 8} fill="var(--mute)" fontSize="19">Cost repaid</text></svg><p>{text}</p></div>;
}
