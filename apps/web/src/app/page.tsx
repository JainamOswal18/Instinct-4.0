'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { estimate } from '@eaas/pricing';
import { inr } from '@/lib/api';
import { House } from '@/ui/House';
import { Icon, Logo, type IconName } from '@/ui/icons';
import { Brand, ThemeButton } from '@/ui/parts';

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
      <header className="row" style={{ maxWidth: 1280, margin: '0 auto', padding: '16px 24px', gap: '12px 28px' }}>
        <Brand />
        <nav aria-label="Main" className="topnav" style={{ marginRight: 'auto' }}><a className="nav" href="#services">Services</a><a className="nav" href="#how">How it works</a><a className="nav" href="#terms">What you agree to</a></nav>
        <div className="row" style={{ gap: 8, marginLeft: 'auto' }}><ThemeButton /><Link className="nav" href="/login">Sign in</Link><Link className="b1" href="/start">Get started</Link></div>
      </header>
      <main>
        <section style={{ background: sky, color: !dark && (day || dusk) ? '#10203A' : '#F4F7FF', transition: 'background .5s', overflow: 'hidden' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', padding: '56px 24px 0', display: 'flex', flexWrap: 'wrap', gap: '24px 48px', alignItems: 'stretch' }}>
            <div className="col" style={{ flex: '1 1 min(400px, 100%)', gap: 22, paddingBottom: 48 }}>
              <h1 style={{ fontSize: 'clamp(36px,3.9vw,56px)' }}>Solar on your roof.<br />We own it, you use it.</h1>
              <p style={{ fontSize: 21, maxWidth: '32em' }}>We pay for the panels, battery, cooling or EV charger, and we fit and look after them. You pay one monthly subscription.</p>
              <a className="b1" style={{ background: '#1746D1', color: '#fff' }} href="#estimate">Get an estimate</a>
              <div style={{ marginTop: 'auto', maxWidth: 440, paddingTop: 28 }}>
                <label htmlFor="hour" className="between" style={{ fontWeight: 600 }}><span>Drag through the day</span><span>{hour % 12 || 12} {hour < 12 ? 'am' : 'pm'}</span></label>
                <input id="hour" type="range" min={5} max={22} value={hour} onChange={(ev) => setHour(+ev.target.value)} style={{ accentColor: '#F2A100' }} />
                <p aria-live="polite" style={{ minHeight: '3em' }}>{story(hour)}</p>
              </div>
            </div>
            <div style={{ flex: '1 1 min(560px, 100%)', minWidth: 0, display: 'flex', alignItems: 'flex-end' }}><House hour={hour} /></div>
          </div>
        </section>
        <section id="estimate" className="row" style={{ maxWidth: 1280, margin: '0 auto', padding: '80px 24px', gap: '40px 64px' }}>
          <div className="col" style={{ flex: '1 1 min(420px, 100%)', gap: 18 }}>
            <h2 style={{ fontSize: 'clamp(32px,3.4vw,44px)' }}>What would it cost me?</h2>
            <p className="mute" style={{ maxWidth: '36em' }}>Set your usual electricity bill. This is a rough guide for solar with a 5-year lock-in. An engineer confirms the real figure after a visit.</p>
            <label htmlFor="bill" className="between" style={{ alignItems: 'baseline', fontWeight: 600 }}>My monthly bill<span style={{ fontSize: 32 }}>{inr(bill)}</span></label>
            <input id="bill" type="range" min={1000} max={12000} step={250} value={bill} onChange={(ev) => setBill(+ev.target.value)} />
          </div>
          <div className="panel soft col" style={{ flex: '1 1 min(480px, 100%)', gap: 18, padding: 32 }}>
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
        <section id="services" className="blue"><div className="col" style={{ maxWidth: 1280, margin: '0 auto', padding: '72px 24px', gap: 36 }}>
          <h2 style={{ fontSize: 'clamp(32px,3.4vw,44px)' }}>Four services, one subscription</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(240px,100%),1fr))', gap: 32 }}>{SERVICES.map(([i, t, d]) => <div key={t} className="col" style={{ gap: 10 }}><Icon name={i} size={44} /><h3 style={{ fontSize: 24 }}>{t}</h3><p>{d}</p></div>)}</div>
        </div></section>
        <section id="how" className="col" style={{ maxWidth: 1280, margin: '0 auto', padding: '80px 24px', gap: 32 }}>
          <h2 style={{ fontSize: 'clamp(32px,3.4vw,44px)' }}>From sign-up to switch-on</h2>
          <ol style={{ listStyle: 'none', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(300px,100%),1fr))', gap: '28px 40px' }}>{STEPS.map(([t, d], i) => <li key={t} className="col" style={{ borderTop: '3px solid var(--ink)', paddingTop: 14, gap: 6 }}><strong style={{ fontSize: 22 }}>{i + 1}. {t}</strong><span className="mute">{d}</span></li>)}</ol>
        </section>
        <section id="terms" className="sunt"><div className="row" style={{ maxWidth: 1280, margin: '0 auto', padding: '72px 24px', gap: '32px 64px', alignItems: 'flex-start' }}>
          <h2 style={{ fontSize: 'clamp(32px,3.4vw,44px)', flex: '1 1 min(360px, 100%)' }}>What you agree to, in plain words</h2>
          <div style={{ flex: '1 1 min(560px, 100%)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(240px,100%),1fr))', gap: '24px 36px' }}>
            <p><strong>We own the equipment.</strong> If it breaks, fixing it is our job and our cost.</p><p><strong>You choose the lock-in.</strong> Longer terms cost less each month. We agree it with you.</p>
            <p><strong>Leaving early has a fee.</strong> You see it before you sign, and it falls every month.</p><p><strong>Extra energy is ours.</strong> We size the system so there is very little of it.</p>
          </div>
        </div></section>
      </main>
      <footer className="row mute" style={{ maxWidth: 1280, margin: '0 auto', padding: '36px 24px', gap: '12px 24px' }}><Logo size={32} /><span style={{ marginRight: 'auto' }}>EaaS Nexus. Prices are early estimates, not an offer.</span><Link className="nav" href="/login">Sign in</Link></footer>
    </>
  );
}
