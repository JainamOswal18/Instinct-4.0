'use client';
import Link from 'next/link';
import { createContext, useContext, useState } from 'react';
import { SLOTS } from '@eaas/contract';
import { api, longDate, monthName, nextDays, useApi, type Invoice, type Me, type Site, type SiteRow, type Visit } from '@/lib/api';
import { Area, Chips, Dialog, useAction } from './parts';

export const SiteContext = createContext<{ site: Site; me: Me } | null>(null);
export const useSite = () => useContext(SiteContext)!;

export function useMySite(on: boolean) {
  const list = useApi<{ sites: SiteRow[] }>(on ? '/sites' : null, { refreshInterval: 60_000 });
  const [chosen, setChosen] = useState<string | null>(null);
  const homes = list.data?.sites ?? [];
  // The newest home, unless an earlier one was picked from the account menu.
  const id = homes.find((h) => h.id === chosen)?.id ?? homes[0]?.id;
  const one = useApi<Site>(id ? `/sites/${id}` : null, { refreshInterval: 15_000 });
  const none = list.data && !id ? new Error('There is no home on this account yet.') : undefined;
  return { site: one.data, homes, pick: setChosen, error: one.data ? undefined : (list.error ?? one.error ?? none) };
}

export const billName = (i: Invoice) => (i.lines[0]?.label === 'Early exit fee' ? 'Exit fee' : i.periodStart ? `${monthName(i.periodStart)} bill` : 'First month');
/** For example "3 kW solar and 5 kWh battery", or the add-ons when there is neither. */
export const systemName = (p: { systemKw: number; batteryKwh: number }, services: string[]) => [p.systemKw ? `${p.systemKw} kW solar` : '', p.batteryKwh ? `${p.batteryKwh} kWh battery` : ''].filter(Boolean).join(' and ') || services.join(' and ');
export const isRunning = (s: Site) => s.status === 'LIVE';

export function NotYet({ title }: { title: string }) {
  const { site } = useSite();
  if (site.status === 'ENDED' || site.status === 'CANCELLED') return <div className="wrap col" style={{ gap: 14 }}><h1>{title}</h1><p>{site.status === 'ENDED' ? 'Your plan has ended, so there are no new readings. You can still download the ones we have.' : 'This plan was cancelled, so there are no readings.'}</p>{site.status === 'ENDED' && <a className="b1" href={`/v1/sites/${site.id}/energy.csv`} download>Download my data</a>}</div>;
  return <div className="wrap col" style={{ gap: 14 }}><h1>{title}</h1><p>This fills in once your system is switched on.</p><Link className="b1" href="/app">See where things are</Link></div>;
}

const KINDS = { Problem: ['Report a problem', 'What is wrong?'], Bill: ['Query this bill', 'Which line looks wrong?'], Change: ['Ask for a change', 'What would you like to change?'], 'Add-on': ['Ask for a price', 'Anything we should know?'], 'Call back': ['Request a call back', 'What is it about, and when suits you?'] } as const;

/** One form for everything a customer can ask for. */
export function AskButton({ kind, title, text, label, className = 'b2' }: { kind: keyof typeof KINDS; title?: string; text?: string; label?: string; className?: string }) {
  const { site } = useSite();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [body, setBody] = useState(text ?? '');
  const [name, prompt] = KINDS[kind];
  return (
    <>
      <button type="button" className={className} onClick={() => { setOpen(true); setSent(false); }}>{label ?? name}</button>
      <Dialog title={title ?? name} open={open} onClose={() => setOpen(false)}>
        {sent ? <p role="status">Sent. We reply in <Link href="/app/care">Care</Link>, and you get a notification.</p> : (
          <form className="col" style={{ gap: 16 }} onSubmit={(e) => { e.preventDefault(); act.run(() => api('/tickets', 'POST', { siteId: site.id, kind, title: title ?? (body.split(/[.\n]/)[0].slice(0, 80) || name), body })).then((ok) => { if (ok) { setSent(true); setBody(text ?? ''); } }); }}>
            <Area label={prompt} value={body} onChange={setBody} error={act.fields.body} />{act.message}<button className="b1" disabled={act.busy}>{act.busy ? 'Sending…' : 'Send'}</button>
          </form>
        )}
      </Dialog>
    </>
  );
}

const PURPOSE = { survey: 'We measure the roof, check the wiring and talk through your plan. It takes about an hour.', install: 'We fit everything and test it. Allow about 6 hours.', service: 'Panel cleaning and a check of the wiring. Someone needs to be home to open the terrace.' };

export function VisitCard({ visit }: { visit: Visit }) {
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState('');
  const [slot, setSlot] = useState<string>(visit.slot);
  return (
    <section className="panel tint col" style={{ gap: 8 }}>
      <h2>{visit.kind === 'install' ? 'Installation' : 'Next visit'}</h2>
      <p style={{ fontSize: 21, fontWeight: 600 }}>{longDate(visit.day)}</p><p>{visit.slot}, by {visit.engineer}</p><p>{PURPOSE[visit.kind]}</p>
      {act.message}
      <div className="row" style={{ gap: 10, marginTop: 8 }}>
        {visit.confirmed ? <span className="pill ok">You confirmed this</span> : <button type="button" className="b1" disabled={act.busy} onClick={() => act.run(() => api(`/visits/${visit.id}/confirm`, 'POST'))}>Confirm</button>}
        <button type="button" className="b2" style={{ borderColor: 'var(--mute)' }} onClick={() => setOpen(true)}>Change the time</button>
      </div>
      <Dialog title="Change the time" open={open} onClose={() => setOpen(false)}>
        <Chips label="Day" options={nextDays(1, 7)} value={day} show={longDate} onPick={setDay} error={act.fields.day} /><Chips label="Time" options={SLOTS} value={slot} onPick={setSlot} />{act.message}
        <button type="button" className="b1" disabled={act.busy || !day} onClick={() => act.run(() => api(`/visits/${visit.id}/reschedule`, 'POST', { day, slot })).then((ok) => ok && setOpen(false))}>Save the new time</button>
      </Dialog>
    </section>
  );
}
