'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { estimate } from '@eaas/pricing';
import { inr } from '@/lib/api';
import { House } from '@/ui/House';
import { Icon, Logo, type IconName } from '@/ui/icons';
import { Brand, Menu, ThemeButton } from '@/ui/parts';

const SERVICES: [IconName, string, string][] = [
  ['panel', 'Solar', 'Panels sized to what your home uses, cleaned and repaired by us.'],
  ['battery', 'Battery', 'Keeps lights, fans and fridge running in a power cut.'],
  ['cool', 'Cooling', 'An efficient AC, with servicing included.'],
  ['car', 'EV charging', 'A home charger that prefers your solar hours.'],
];
const STEPS = [
  ['Tell us about your home', 'Your address, a recent bill and the services you want. You get a rough price straight away.'],
  ['Send photos of the site', 'Roof, meter and parking spot, taken on your phone.'],
  ['Meet the engineer', 'They measure up, check the wiring and talk through what you need.'],
  ['Agree your plan', 'See the price, choose a lock-in, sign and pay the first month.'],
  ['We install it', 'Follow each stage in the app until it is tested and live.'],
  ['Use it', 'Watch your energy, get one clear bill, and tell us if anything is wrong.'],
];
const MENU = [['Services', '#services'], ['How it works', '#how'], ['What you agree to', '#terms']];
const story = (h: number) =>
  h < 7 ? 'Before sunrise, your home runs on the last of the battery and the grid.' : h < 10 ? 'The panels wake up and start covering breakfast.' : h < 16 ? 'Full sun. The roof runs your home and fills the battery.' : h < 19 ? 'The sun drops and the battery takes over.' : 'Evening peak. The battery carries your lights, fans and TV.';

export default function Website() {
  const [hour, setHour] = useState(10);
  const [bill, setBill] = useState(5750);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const read = () => setDark(document.documentElement.dataset.theme === 'dark');
    read();
    window.addEventListener('themechange', read);
    return () => window.removeEventListener('themechange', read);
  }, []);
  const day = hour >= 6 && hour <= 17;
  const dusk = [5, 6, 17, 18].includes(hour);
  const sky = dark ? (day ? '#17305F' : '#0A1120') : dusk ? '#FFD9A0' : day ? '#BFE0FF' : '#1B2A4F';
  const e = estimate({ monthlyBill: bill, lockInMonths: 60 });
  const good = e && e.saving > 0 ? e : null;
  const after = good ? good.fee + good.billAfter : 0;
  return (
    <>
      <header className="row" style={{ maxWidth: 1280, margin: '0 auto', padding: '10px 18px', gap: '12px 28px', flexWrap: 'nowrap' }}>
        <Brand />
        <nav aria-label="Main" className="topnav hide-s" style={{ marginRight: 'auto' }}>{MENU.map(([t, href]) => <a key={t} className="nav" href={href}>{t}</a>)}</nav>
        <div className="row" style={{ gap: 8, marginLeft: 'auto' }}><ThemeButton /><Link className="nav hide-s" href="/login">Sign in</Link><Link className="b1 hide-s" href="/start">Get started</Link>
          <span className="only-s"><Menu label="Menu" button={<span className="ib"><Icon name="menu" size={26} /></span>}>{MENU.map(([t, href]) => <a key={t} className="nav" href={href}>{t}</a>)}<Link className="nav" href="/login">Sign in</Link><Link className="b1" style={{ display: 'flex', margin: '8px 4px 4px' }} href="/start">Get started</Link></Menu></span></div>
      </header>
      <main>
        <section style={{ background: sky, color: !dark && (day || dusk) ? '#10203A' : '#F4F7FF', transition: 'background .5s', overflow: 'hidden' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', padding: 'clamp(28px,5vw,56px) clamp(18px,3vw,24px) 0', display: 'flex', flexWrap: 'wrap', gap: '8px 48px', alignItems: 'stretch' }}>
            <div className="col" style={{ flex: '1 1 min(400px, 100%)', gap: 'clamp(16px,2vw,22px)', paddingBottom: 'clamp(4px,4vw,48px)' }}>
              <h1 style={{ fontSize: 'clamp(28px,8.4vw,56px)' }}>Solar on your roof.<br />We own it, you use it.</h1>
              <p style={{ fontSize: 'clamp(18px,2vw,21px)', maxWidth: '32em' }}>We pay for the panels, battery, cooling or EV charger, and we fit and look after them. You pay one monthly subscription.</p>
              <a className="b1" style={{ background: '#1746D1', color: '#fff' }} href="#estimate">Get an estimate</a>
              <p className="only-s" style={{ gap: 6, alignItems: 'center' }}>Already with us? <Link href="/login" className="tapline" style={{ color: 'inherit', fontWeight: 600 }}>Sign in</Link></p>
              <div style={{ marginTop: 'auto', maxWidth: 440, paddingTop: 'clamp(4px,2vw,28px)', width: '100%' }}>
                <label htmlFor="hour" className="between" style={{ fontWeight: 600 }}><span>Drag through the day</span><span>{hour % 12 || 12} {hour < 12 ? 'am' : 'pm'}</span></label>
                <input id="hour" type="range" min={5} max={22} value={hour} onChange={(ev) => setHour(+ev.target.value)} style={{ accentColor: '#F2A100' }} />
                <p aria-live="polite" style={{ minHeight: '3em' }}>{story(hour)}</p>
              </div>
            </div>
            <div style={{ flex: '1 1 min(560px, 100%)', minWidth: 0, display: 'flex', alignItems: 'flex-end' }}><House hour={hour} /></div>
          </div>
        </section>
        <section id="estimate" className="row sec" style={{ gap: '28px 64px' }}>
          <div className="col" style={{ flex: '1 1 min(420px, 100%)', gap: 18 }}>
            <h2 style={{ fontSize: 'clamp(27px,3.4vw,44px)' }}>What would it cost me?</h2>
            <p className="mute" style={{ maxWidth: '36em' }}>Set your usual electricity bill. This is a rough guide for solar with a 5-year lock-in. An engineer confirms the real figure after a visit.</p>
            <label htmlFor="bill" className="between" style={{ alignItems: 'baseline', fontWeight: 600 }}>My monthly bill<span style={{ fontSize: 32 }}>{inr(bill)}</span></label>
            <input id="bill" type="range" min={1000} max={12000} step={250} value={bill} onChange={(ev) => setBill(+ev.target.value)} />
          </div>
          <div className="panel soft col" style={{ flex: '1 1 min(480px, 100%)', gap: 18, padding: 'clamp(20px,3vw,32px)' }}>
            {good ? (
              <>
                <div><div className="between"><span>Today</span><strong>{inr(bill)}</strong></div><div style={{ height: 38, borderRadius: 10, background: 'var(--mute)', marginTop: 6 }} /></div>
                <div>
                  <div className="between"><span>With EaaS Nexus</span><strong>{inr(after)}</strong></div>
                  <div style={{ display: 'flex', marginTop: 6, gap: 3 }}><div style={{ height: 38, borderRadius: '10px 4px 4px 10px', background: 'var(--brand)', width: `${(good.fee / bill) * 100}%` }} /><div style={{ height: 38, borderRadius: '4px 10px 10px 4px', background: 'var(--mute)', width: `${(good.billAfter / bill) * 100}%` }} /></div>
                  <p className="mute small" style={{ marginTop: 6 }}>{inr(good.fee)} subscription and {inr(good.billAfter)} left on your electricity bill</p>
                </div>
                <p style={{ fontSize: 24, fontWeight: 600 }}>About {inr(bill - after)} less each month</p>
                <p className="mute small">Based on a {good.systemKw} kW system, MSEDCL home rates for 2026-27 and no government support. Includes GST.</p>
              </>
            ) : (
              <div><p style={{ fontSize: 24, fontWeight: 600 }}>Solar isn&rsquo;t worth it for you yet</p><p style={{ marginTop: 8 }}>At this bill, a subscription would cost more than it saves. Cooling may suit you better.</p></div>
            )}
            <Link className="b1" href={`/start?bill=${bill}`}>Get my own estimate</Link>
          </div>
        </section>
        <section id="services" className="blue"><div className="col sec" style={{ gap: 'clamp(24px,3vw,36px)' }}>
          <h2 style={{ fontSize: 'clamp(27px,3.4vw,44px)' }}>Four services, one subscription</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(240px,42%),1fr))', gap: 'clamp(24px,3vw,32px) clamp(18px,3vw,32px)' }}>{SERVICES.map(([i, t, d]) => <div key={t} className="col" style={{ gap: 10 }}><Icon name={i} size={40} /><h3 style={{ fontSize: 'clamp(20px,2vw,24px)' }}>{t}</h3><p>{d}</p></div>)}</div>
        </div></section>
        <section id="how" className="col sec" style={{ gap: 'clamp(22px,3vw,32px)' }}>
          <h2 style={{ fontSize: 'clamp(27px,3.4vw,44px)' }}>From sign-up to switch-on</h2>
          <ol style={{ listStyle: 'none', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(300px,100%),1fr))', gap: 'clamp(18px,3vw,28px) 40px' }}>{STEPS.map(([t, d], i) => <li key={t} className="col" style={{ borderTop: '3px solid var(--ink)', paddingTop: 14, gap: 6 }}><strong style={{ fontSize: 22 }}>{i + 1}. {t}</strong><span className="mute">{d}</span></li>)}</ol>
        </section>
        <section id="terms" className="sunt"><div className="row sec" style={{ gap: '24px 64px', alignItems: 'flex-start' }}>
          <h2 style={{ fontSize: 'clamp(27px,3.4vw,44px)', flex: '1 1 min(360px, 100%)' }}>What you agree to, in plain words</h2>
          <div style={{ flex: '1 1 min(560px, 100%)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(240px,100%),1fr))', gap: 'clamp(16px,2vw,24px) 36px' }}>
            <p><strong>We own the equipment.</strong> If it breaks, fixing it is our job and our cost.</p><p><strong>You choose the lock-in.</strong> Longer terms cost less each month. We agree it with you.</p>
            <p><strong>Leaving early has a fee.</strong> You see it before you sign, and it falls every month.</p><p><strong>Extra energy is ours.</strong> We size the system so there is very little of it.</p>
          </div>
        </div></section>
      </main>
      <footer className="row mute" style={{ maxWidth: 1280, margin: '0 auto', padding: '36px 24px', gap: '12px 24px' }}><Logo size={32} /><span style={{ marginRight: 'auto' }}>EaaS Nexus. Prices are early estimates, not an offer.</span><Link className="nav" href="/login">Sign in</Link></footer>
    </>
  );
}
