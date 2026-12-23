'use client';
import { useState } from 'react';
import { api, inr } from '@/lib/api';
import { useAction } from '@/ui/parts';
import { AskButton, isRunning, useSite } from '@/ui/site';

const QS = [
  ['What happens in a power cut?', 'Solar alone switches off for safety, to protect people working on the lines. With a battery, your chosen circuits stay on.'], ['Can I clean the panels myself?', "Please don't climb on the roof. Cleaning visits are included."],
  ["Why don't I get paid for extra energy?", 'We own the equipment and size it to your use. Solar covers your use each month, and any units left at month end are ours.'], ['Can I sell my home?', 'Yes. The new owner can take on the plan, you can take the system with you, or you can end the plan. Start from Moving home in your account menu.'], ['How do I change my lock-in?', 'Ask us from My plan. A longer lock-in may lower your monthly price.'],
];
const GUIDES = [
  ['Reading your two bills', 'What we charge and what your electricity company charges', 'Our bill is the same every month: your subscription and GST. Your electricity company bills you separately for the units solar did not cover, plus its fixed charge. Compare the two together with your old bill to see what you save.'],
  ['Your first month with solar', 'What to expect in the app', 'Output changes with the weather, so judge it by the month and not the day. A cloudy day can make half of what a clear one does. Your electricity company may take a full billing cycle to show the lower units.'],
  ['Solar in the monsoon', 'Why output drops and when to worry', 'From June to August, panels often make about a quarter less than usual. That is normal and already in our yearly promise. We compare your roof with the weather every day, and contact you if it falls behind.'],
  ['Is a battery right for you?', "What it can and can't run", 'A battery is for power cuts. 5 kWh runs lights, fans, wifi and a fridge for an evening. It is not meant for an AC or a geyser. It adds to your monthly price, because solar already offsets your evening use on the bill.'],
];

export default function Help() {
  const { site } = useSite();
  const act = useAction();
  const [q, setQ] = useState('Why did I still get a bill from my electricity company?');
  const [a, setA] = useState<{ answer: string; source: 'gemini' | 'figures' } | null>(null);
  return (
    <>
      <section className="tint"><div className="col" style={{ maxWidth: 1280, margin: '0 auto', padding: 'clamp(26px,4vw,44px) clamp(18px,3vw,24px)', gap: 16 }}><h1 style={{ fontSize: 'clamp(30px,4vw,42px)' }}>How can we help?</h1>
        {isRunning(site) ? <><form className="row" style={{ gap: 10, maxWidth: 760, alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); act.run(async () => setA(await api(`/sites/${site.id}/ask`, 'POST', { question: q }))); }}><label style={{ flex: '1 1 320px' }}><span style={{ fontWeight: 600 }}>Ask the energy advisor</span><textarea className="f" rows={2} value={q} maxLength={500} onChange={(e) => setQ(e.target.value)} /></label><button className="b1" disabled={act.busy || !q.trim()}>{act.busy ? 'Thinking…' : 'Ask'}</button></form>
          <p className="mute small" style={{ maxWidth: 760 }}>Google Gemini words the answer from your usage and plan figures. We don&rsquo;t send it your name or address.</p>{act.message}
          <div aria-live="polite">{a && <div className="panel" style={{ maxWidth: 760, background: 'var(--card)' }}><p>{a.answer}</p><p className="mute small" style={{ marginTop: 8 }}>{a.source === 'gemini' ? 'Written by AI from your figures. It can be wrong, so check anything important with our team.' : 'An automatic answer from your figures.'}</p></div>}</div></>
          : <p>{site.status === 'ENDED' || site.status === 'CANCELLED' ? 'The energy advisor works while a plan is running. Our team can still help you.' : 'The energy advisor starts once your system is switched on. Until then, ask our team.'}{site.estimate && !site.contract && site.status !== 'CANCELLED' ? ` Your estimate is about ${inr(site.estimate.fee)} a month.` : ''}</p>}
      </div></section>
      <div className="wrap cols" style={{ paddingTop: 44 }}>
        <section><h2 style={{ marginBottom: 8 }}>Common questions</h2>{QS.map(([t, d]) => <details key={t} style={{ borderBottom: '1px solid var(--line)', padding: '4px 0' }}><summary style={{ cursor: 'pointer', fontWeight: 600 }}>{t}</summary><p style={{ padding: '2px 0 12px' }}>{d}</p></details>)}</section>
        <section className="col" style={{ gap: 14 }}><h2>Talk to a person</h2><AskButton kind="Call back" className="b1" /><AskButton kind="Problem" /><p><strong>Sparks, smoke or a burning smell?</strong> If it is safe, switch off the main switch. Stay away from the panels, leave the area and call <a href="tel:112">112</a>.</p></section>
        <section><h2 style={{ marginBottom: 8 }}>Guides</h2>{GUIDES.map(([t, d, b]) => <details key={t} style={{ borderBottom: '1px solid var(--line)', padding: '12px 0' }}><summary style={{ cursor: 'pointer' }}><strong>{t}</strong><br /><span className="mute">{d}</span></summary><p style={{ marginTop: 8 }}>{b}</p></details>)}</section>
      </div>
    </>
  );
}
