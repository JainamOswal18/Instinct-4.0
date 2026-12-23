'use client';
import { useState } from 'react';
import { api, inr, monthName, shortDate, useApi, type Invoice } from '@/lib/api';
import { Chips, Dialog, useAction, Wait } from '@/ui/parts';
import { AskButton, useSite } from '@/ui/site';

const nameOf = (i: Invoice) => (i.lines[0]?.label === 'Early exit fee' ? 'Exit fee' : i.periodStart ? `${monthName(i.periodStart)} bill` : 'First month');

export default function Bills() {
  const { site, me } = useSite();
  const act = useAction();
  const { data, error } = useApi<{ invoices: Invoice[]; discomEstimate: number | null }>(site.contract ? `/sites/${site.id}/invoices` : null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  if (!site.contract) return <div className="wrap"><h1>Bills</h1><p style={{ marginTop: 10 }}>Your first bill appears when you accept a plan.</p></div>;
  if (!data) return <Wait error={error} />;
  const bill = data.invoices.find((i) => i.id === chosen) ?? data.invoices.filter((i) => !i.paidAt).at(-1) ?? data.invoices[0];
  const autopay = Boolean(me.user.prefs.autopay);
  return (
    <div className="wrap row" style={{ gap: '44px 72px', alignItems: 'flex-start' }}>
      <section className="col" style={{ flex: '1 1 min(420px, 100%)', gap: 14 }}>
        <h1>{nameOf(bill)}</h1><p className="mute">{bill.periodStart && bill.periodEnd ? `${shortDate(bill.periodStart)} to ${shortDate(bill.periodEnd)}. ` : ''}Bill {String(bill.number).padStart(4, '0')}.</p>
        {bill.lines.map((l) => <div key={l.label} className="between"><span>{l.label}</span><span>{inr(l.amount)}</span></div>)}
        {!bill.lines[0]?.label.includes('exit') && <div className="between"><span>Repairs and cleaning</span><span>Included</span></div>}
        <div className="between" style={{ borderTop: '2px solid var(--ink)', paddingTop: 14, fontSize: 26, fontWeight: 600 }}><span>{bill.paidAt ? `Paid ${shortDate(bill.paidAt)}` : `Due ${shortDate(bill.dueAt)}`}</span><span>{inr(bill.total)}</span></div>
        {bill.paidAt && <p className="good">Paid by {bill.method}</p>}
        <div className="row noprint" style={{ gap: 10 }}>{!bill.paidAt && site.status !== 'CANCELLED' && <button type="button" className="b1" onClick={() => setPaying(bill)}>Pay {inr(bill.total)}</button>}<button type="button" className="b2" onClick={() => window.print()}>Print or save as PDF</button></div>
        {data.discomEstimate !== null && <div className="panel soft" style={{ padding: '18px 20px' }}><strong>Your electricity company still bills you too</strong><p>Expect about {inr(data.discomEstimate)} from {site.profile.discom} in a typical month, for grid units and its fixed charge. It isn&rsquo;t part of this bill.</p></div>}
      </section>
      <div className="col noprint" style={{ flex: '1.3 1 min(480px, 100%)', minWidth: 0, maxWidth: '100%', gap: 32 }}>
        <section className="panel tint row" style={{ gap: 16 }}><div style={{ flex: '1 1 260px' }}><h2>{autopay ? 'Autopay is on' : 'Pay automatically'}</h2><p>{autopay ? 'New bills are paid the day they arrive. This is a test payment, so no money moves.' : 'We take the exact bill amount by UPI the day it arrives. Turn it off whenever you like.'}</p></div><button type="button" className={autopay ? 'b2' : 'b1'} disabled={act.busy} onClick={() => act.run(() => api('/me', 'PATCH', { autopay: !autopay }))}>{autopay ? 'Turn off' : 'Set up autopay'}</button>{act.message}</section>
        <section style={{ minWidth: 0 }}><h2 style={{ marginBottom: 6 }}>All bills</h2><div className="scroll"><table className="stack" style={{ minWidth: 460 }}><thead><tr><th scope="col">Bill</th><th scope="col">Status</th><th scope="col" className="n">Amount</th><th scope="col"><span className="sr">Open</span></th></tr></thead><tbody>{data.invoices.map((i) => <tr key={i.id}><th scope="row">{nameOf(i)}</th><td className="mute" style={{ gridArea: '2 / 1' }}>{i.paidAt ? `Paid ${shortDate(i.paidAt)}` : `Due ${shortDate(i.dueAt)}`}</td><td className="n" style={{ gridArea: '1 / 2', fontWeight: 600 }}>{inr(i.total)}</td><td className="n" style={{ gridArea: '2 / 2' }}><button type="button" className="link" aria-label={`View ${nameOf(i)}`} onClick={() => { setChosen(i.id); window.scrollTo({ top: 0 }); }}>View</button></td></tr>)}</tbody></table></div></section>
        <section className="col" style={{ gap: 8 }}><h2>Something not right?</h2><p>Tell us which line looks wrong and we will check it.</p><AskButton kind="Bill" label="Query this bill" text={`About bill ${String(bill.number).padStart(4, '0')}: `} /></section>
      </div>
      {paying && <Pay bill={paying} onClose={() => setPaying(null)} />}
    </div>
  );
}

/** Stand-in for the payment company's window. */
function Pay({ bill, onClose }: { bill: Invoice; onClose: () => void }) {
  const act = useAction();
  const [method, setMethod] = useState<'UPI' | 'Card' | 'Net banking'>('UPI');
  const [result, setResult] = useState<'paid' | 'failed' | null>(null);
  const pay = (ok: boolean) => act.run(async () => {
    const { paymentId } = await api<{ paymentId: string }>(`/invoices/${bill.id}/pay`, 'POST', { method });
    const { paid } = await api<{ paid: boolean }>(`/payments/${paymentId}/finish`, 'POST', { ok });
    setResult(paid ? 'paid' : 'failed');
  });
  return (
    <Dialog title={result === 'paid' ? 'Payment received' : `Pay ${inr(bill.total)}`} open onClose={onClose}>
      {result === 'paid' ? <><p role="status">Thank you. {bill.number === 1 ? 'We will book your installation next.' : 'This bill is settled.'}</p><button type="button" className="b1" onClick={onClose}>Done</button></> : <>
        <p className="panel sunt" style={{ padding: '12px 16px' }}>Test payment. No real money moves, and we never ask for card details here.</p>
        {result === 'failed' && <p role="alert" className="bad">The payment did not go through. Nothing was taken. Try again.</p>}
        <Chips label="Pay with" options={['UPI', 'Card', 'Net banking'] as const} value={method} onPick={setMethod} />{act.message}
        <div className="row paybtns" style={{ gap: 10 }}><button type="button" className="b1" disabled={act.busy} onClick={() => pay(true)}>{act.busy ? 'Paying…' : `Pay ${inr(bill.total)}`}</button><button type="button" className="b2" disabled={act.busy} onClick={() => pay(false)}>Test a failed payment</button></div>
      </>}
    </Dialog>
  );
}
