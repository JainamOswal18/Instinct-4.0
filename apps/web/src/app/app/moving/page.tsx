'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api, inr, longDate, nextDays, useApi, type Site, type Ticket } from '@/lib/api';
import { Icon, type IconName } from '@/ui/icons';
import { Area, Field, useAction, Wait } from '@/ui/parts';
import { AskButton, useSite } from '@/ui/site';
import { Thread } from '@/ui/Thread';

const TITLE = 'Moving home';
type Way = 'handover' | 'move' | 'end';
const PHONE = /^(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/;

const NEXT: Record<Way, string[]> = {
  handover: ['We call the new owner and explain the plan.', 'They sign for the months that are left.', 'Your billing stops on the day it passes to them.'],
  move: ['We check the new roof and wiring, as we did here.', 'You get a price for the move before anything is touched.', 'If you say yes, we take the system down and fit it again.'],
  end: ['We confirm the final amount with you in writing.', 'We book a day to take the equipment away.', 'Your plan ends and billing stops.'],
};

/** The same three choices, before anything is on the roof. */
const before = (paid: boolean): Record<Way, string[]> => ({
  handover: [NEXT.handover[0], 'They sign the plan in their name.', 'We install and they pay from then on.'],
  move: ['We put this installation on hold.', 'We check the new roof and wiring.', `You get a new price. If it does not suit you, ${paid ? 'we refund your first month' : 'you owe nothing'}.`],
  end: ['We call off the installation.', paid ? 'We refund your first month.' : 'You owe nothing.', 'Your plan is closed.'],
});

export default function Moving() {
  const { site } = useSite();
  const { data, error } = useApi<{ tickets: Ticket[] }>('/tickets', { refreshInterval: 15_000 });
  const act = useAction();
  const [way, setWay] = useState<Way>('handover');
  const [day, setDay] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [pin, setPin] = useState('');
  const [note, setNote] = useState('');
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const c = site.contract;

  if (site.status === 'ENDED' || site.status === 'CANCELLED') return <div className="wrap col" style={{ gap: 14 }}><h1>Moving home</h1><p>You have no active plan, so there is nothing to move. If you would like us at your new home, ask for a call and we will start again there.</p><AskButton kind="Call back" className="b1" text="I have moved and would like to talk about my new home." /></div>;
  if (!c) return <div className="wrap col" style={{ gap: 14, maxWidth: 760 }}><h1>Moving home</h1><p>You haven&rsquo;t signed a plan yet, so moving costs you nothing. The price and design are made for this roof, so tell us before we go further.</p><AskButton kind="Change" className="b1" title="Moving before we start" label="Tell us your new address" text="I am moving. My new address is " /></div>;
  if (!data) return <Wait error={error} />;

  const open = data.tickets.filter((t) => t.title.startsWith(TITLE) && t.status !== 'Fixed');
  const first = nextDays(1, 1)[0];
  const fee = !c.startsAt ? 'There is no fee before we switch you on.' : c.exitFee > 0 ? `The early exit fee today is ${inr(c.exitFee)}. It falls every month.` : 'Your lock-in is over, so there is no fee.';
  const ways: [Way, IconName, string, string][] = [
    ['handover', 'people', 'Pass the plan to the new owner', c.startsAt ? 'The system stays on the roof and they take over the monthly payment. You pay no exit fee once they sign.' : 'We install here as planned and they take over the monthly payment.'],
    ['move', 'move', c.startsAt ? 'Take the system with me' : 'Install at my new home instead', c.startsAt ? 'We check the new home, then send you a price for the move. You decide after you see it.' : 'We check the new home and send you a new price. You decide after you see it.'],
    ['end', 'cal', 'End the plan', fee],
  ];
  const send = () => {
    const bad: Record<string, string> = {};
    if (!day) bad.day = 'Pick your moving day'; else if (day < first) bad.day = 'Pick a day from tomorrow on';
    if (way === 'handover' && !name.trim()) bad.name = 'Enter their name';
    if (way === 'handover' && !PHONE.test(phone.trim())) bad.phone = 'Enter a 10-digit mobile number';
    if (way === 'move' && !address.trim()) bad.address = 'Enter the new address';
    if (way === 'move' && !/^[1-9]\d{5}$/.test(pin)) bad.pin = 'Enter a 6-digit PIN code';
    setWrong(bad);
    if (Object.keys(bad).length) return;
    const chosen = ways.find((w) => w[0] === way)![2];
    const lines = [`${chosen}.`, `Moving day: ${longDate(day)}.`, way === 'handover' && `New owner: ${name.trim()}, ${phone.trim()}.`, way === 'move' && `New home: ${address.trim()}, ${pin}.`, note.trim()];
    act.run(() => api('/tickets', 'POST', { siteId: site.id, kind: 'Change', title: `${TITLE}: ${chosen.toLowerCase()}`, body: lines.filter(Boolean).join('\n') })).then((ok) => { if (ok) window.scrollTo({ top: 0 }); });
  };

  return (
    <div className="wrap col" style={{ gap: 32 }}>
      <div><h1>Moving home</h1><p className="mute" style={{ marginTop: 8, maxWidth: '40em' }}>{open.length ? 'We have your request. Reply below if anything changes.' : 'Choose what should happen to the system. Nothing changes until we have spoken to you.'}</p></div>
      {open.length > 0 ? (
        <div className="cols">
          <section><h2 style={{ marginBottom: 6 }}>Your request</h2>{open.map((t, i) => <Thread key={t.id} ticket={t} open={i === 0} />)}</section>
          <Steps way={open[0].title.includes('new owner') ? 'handover' : open[0].title.includes('end the plan') ? 'end' : 'move'} site={site} />
        </div>
      ) : (
        <form className="row" style={{ gap: '32px 72px', alignItems: 'flex-start' }} noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
          <div className="col" style={{ flex: '1.4 1 min(480px, 100%)', gap: 24, minWidth: 0 }}>
            <fieldset><legend style={{ marginBottom: 10 }}>What should happen to the system?</legend><div className="col" style={{ gap: 10 }}>{ways.map(([w, icon, t, d]) => (
              <label key={w} className={`choice${way === w ? ' on' : ''}`}><input type="radio" name="way" className="sr" checked={way === w} onChange={() => { setWay(w); setWrong({}); }} /><Icon name={icon} size={28} /><span><strong style={{ fontSize: 19 }}>{t}</strong><br /><span>{d}</span></span></label>))}</div></fieldset>
            <div className="fields">
              <Field label="Moving day" type="date" min={first} value={day} onChange={(e) => setDay(e.target.value)} error={wrong.day} />
              {way === 'handover' && <><Field label="New owner's name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} error={wrong.name} /><Field label="New owner's mobile" type="tel" hint="Ask them first. We call only about this plan." value={phone} onChange={(e) => setPhone(e.target.value)} error={wrong.phone} /></>}
              {way === 'move' && <><Field label="New address" autoComplete="off" value={address} maxLength={160} onChange={(e) => setAddress(e.target.value)} error={wrong.address} /><Field label="New PIN code" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value)} error={wrong.pin} /></>}
            </div>
            <Area label="Anything else? (optional)" value={note} onChange={(v) => setNote(v.slice(0, 1000))} rows={3} />
            {act.message}
            <button className="b1" disabled={act.busy}>{act.busy ? 'Sending…' : 'Send my request'}</button>
          </div>
          <div style={{ flex: '1 1 min(320px, 100%)' }}><Steps way={way} site={site} /></div>
        </form>
      )}
      <p className="mute">Changed your mind, or not sure yet? <Link href="/app/help">Ask our team</Link>.</p>
    </div>
  );
}

const Steps = ({ way, site }: { way: Way; site: Site }) => <section className="panel soft col" style={{ gap: 12 }}><h2>What happens next</h2><ol style={{ paddingLeft: 22, display: 'grid', gap: 10 }}>{(site.contract?.startsAt ? NEXT : before(site.status !== 'ACCEPTED'))[way].map((t) => <li key={t}>{t}</li>)}</ol></section>;
