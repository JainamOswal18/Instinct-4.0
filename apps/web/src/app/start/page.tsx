'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BACKUP_KWH, CHOICES, LOCK_INS, SERVICES, SignupRequest, SLOTS, type BillDetails, type Service } from '@eaas/contract';
import { homeBill, MSEDCL_HOME_2026, unitsFromBill } from '@eaas/pricing';
import { useEstimate } from '@/lib/estimate';
import { api, ApiFail, base64, forget, inr, longDate, nextDays, shrink, years } from '@/lib/api';
import { Icon } from '@/ui/icons';
import { Brand, Chips, Field, ThemeButton, useAction } from '@/ui/parts';

const EMPTY = {
  pin: '', address: '', homeType: 'Independent house', owner: 'Yes', roofAccess: 'Only us', existingSolar: 'No',
  discom: 'MSEDCL', consumerNumber: '', nameOnBill: '', load: '', units: '', phase: 'Single phase', unpaidBills: 'No',
  homeInDay: 'Most days', acs: '1', powerCuts: 'Rarely', planned: [] as string[], goal: 'Lower bills',
  services: ['Solar'] as Service[], backup: 0 as 0 | 5 | 10, months: 60 as (typeof LOCK_INS)[number],
  visitDay: '', visitSlot: SLOTS[0] as string, name: '', phone: '', email: '', language: 'English', consent: false,
};
type Form = typeof EMPTY;
type Photos = Partial<Record<string, { mime: 'image/jpeg'; data: string }>>;
const TITLES = ['Home', 'Bill', 'Usage', 'Services', 'Photos', 'Visit'];
const NEXT = ['Next: your bill', 'Next: how you use power', 'Next: services', 'Next: photos', 'Next: book a visit'];
const SHOTS = [['roof', 'The roof', 'From one corner, so we see all of it'], ['meter', 'The electricity meter', 'Close enough to read the number'], ['switchboard', 'The main switchboard', 'With the cover closed'], ['parking', 'Parking or AC spot', 'Only if you want charging or cooling']] as const;
const SAVED = 'nexus-start';

/** Which step shows each answer, so a rejected answer brings its step back. */
const STEP_OF: Record<string, number> = { pin: 1, address: 1, 'profile.consumerNumber': 2, 'profile.nameOnBill': 2, 'profile.sanctionedLoadKw': 2, 'profile.discom': 2, monthlyUnits: 2, services: 4 };

export default function Start() {
  const router = useRouter();
  const act = useAction();
  const [f, setF] = useState<Form>(EMPTY);
  const [step, setStep] = useState(1);
  const [photos, setPhotos] = useState<Photos>({});
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bill, setBill] = useState('');
  const [note, setNote] = useState('');
  const [ready, setReady] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  const set = (change: Partial<Form>) => { setF((old) => ({ ...old, ...change })); setErrors({}); };
  const pick = <K extends keyof Form>(k: K) => (v: Form[K] extends string ? string : Form[K]) => set({ [k]: v } as Partial<Form>);
  const type = (k: keyof Form) => ({ value: f[k] as string, onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value } as Partial<Form>) });

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED) ?? 'null');
      if (saved) { setF({ ...EMPTY, ...saved.f, visitDay: nextDays(2, 6).includes(saved.f?.visitDay) ? saved.f.visitDay : '' }); setStep(Math.min(saved.step, 5)); }
    } catch {}
    const fromSite = Number(new URLSearchParams(location.search).get('bill'));
    if (fromSite > 0) { history.replaceState(null, '', location.pathname); setBill(String(fromSite)); set({ units: String(unitsFromBill(fromSite, MSEDCL_HOME_2026)) }); }
    setReady(true);
  }, []);
  useEffect(() => { if (ready) try { localStorage.setItem(SAVED, JSON.stringify({ f, step })); } catch {} }, [f, step, ready]);

  const units = Number(f.units);
  const load = Number(f.load);
  const guess = useEstimate(units > 0 && f.services.includes('Solar') && f.existingSolar === 'No' ? { monthlyUnits: Math.round(units), sanctionedLoadKw: load >= 0.5 ? load : undefined, batteryKwh: f.backup, lockInMonths: f.months } : null);
  const saving = guess ? Math.round(guess.saving / 50) * 50 : 0;

  const request = () => ({
    name: f.name, email: f.email, phone: f.phone, password, language: f.language, contactConsent: f.consent, address: f.address, pin: f.pin, monthlyUnits: Math.round(units), services: f.services, batteryKwh: f.backup, lockInMonths: f.months, visitDay: f.visitDay, visitSlot: f.visitSlot,
    profile: { homeType: f.homeType, owner: f.owner, roofAccess: f.roofAccess, existingSolar: f.existingSolar, discom: f.discom, consumerNumber: f.consumerNumber.replace(/\s/g, ''), nameOnBill: f.nameOnBill, sanctionedLoadKw: load, phase: f.phase, unpaidBills: f.unpaidBills, homeInDay: f.homeInDay, acs: f.acs, powerCuts: f.powerCuts, planned: f.planned, goal: f.goal },
  });
  /** The same rules the server uses, cut down to the answers on one step. */
  const wrong = (n: number) => {
    const found: Record<string, string> = {};
    const r = SignupRequest.safeParse(request());
    if (!r.success) for (const i of r.error.issues) { const key = i.path.join('.'); if ((STEP_OF[key] ?? 6) === n) found[key] ??= i.message; }
    return found;
  };
  const go = (n: number) => { setStep(n); setErrors({}); requestAnimationFrame(() => { top.current?.focus(); window.scrollTo({ top: 0 }); }); };
  const forward = () => { const bad = wrong(step); setErrors(bad); if (!Object.keys(bad).length) go(step + 1); };

  const submit = () => act.run(async () => {
    for (let n = 1; n <= 6; n++) { const bad = wrong(n); if (Object.keys(bad).length) { if (n !== step) go(n); setErrors(bad); throw new Error('Check the highlighted answers'); } }
    let siteId: string;
    try {
      ({ siteId } = await api<{ siteId: string }>('/signup', 'POST', request()));
    } catch (e) {
      if (e instanceof ApiFail) setErrors(e.fields);
      throw e;
    }
    localStorage.removeItem(SAVED);
    // The account exists now, so a failed photo must not block it. Home asks for anything missing.
    for (const [kind, p] of Object.entries(photos)) if (p) await api(`/sites/${siteId}/photos`, 'POST', { kind, ...p }).catch(() => {});
    await forget();
    router.replace('/app');
  });

  const readBill = (file?: File) => file && act.run(async () => {
    setNote('');
    const isPdf = file.type === 'application/pdf';
    if (isPdf && file.size > 2_000_000) throw new Error('That PDF is over 2 MB. Take a photo of the first page instead.');
    const found = await api<BillDetails>('/read-bill', 'POST', isPdf ? { mime: 'application/pdf', data: await base64(file) } : await shrink(file));
    set({
      ...(found.discom ? { discom: found.discom } : {}), ...(found.consumerNumber ? { consumerNumber: found.consumerNumber } : {}), ...(found.nameOnBill ? { nameOnBill: found.nameOnBill } : {}),
      ...(found.sanctionedLoadKw ? { load: String(found.sanctionedLoadKw) } : {}), ...(found.monthlyUnits ? { units: String(found.monthlyUnits) } : {}), ...(found.phase ? { phase: found.phase } : {}),
    });
    if (found.monthlyUnits) setBill(String(homeBill(found.monthlyUnits, MSEDCL_HOME_2026)));
    setNote('We filled in what we could read. Check each answer against your bill.');
  });
  const addPhoto = (kind: string, file?: File) => file && act.run(async () => { const p = await shrink(file); setPhotos((old) => ({ ...old, [kind]: p })); });
  const err = (k: string) => errors[k];
  const heading = (t: string, d: string) => <div><h1 ref={top} tabIndex={-1} style={{ outline: 'none' }}>{t}</h1><p className="mute" style={{ marginTop: 8 }}>{d}</p></div>;

  return (
    <>
      <header className="row" style={{ maxWidth: 1200, margin: '0 auto', padding: '10px 18px', gap: 12, flexWrap: 'nowrap' }}><span style={{ marginRight: 'auto' }}><Brand /></span><ThemeButton /><span className="mute small hide-s">Saved on this device</span></header>
      <main style={{ maxWidth: 1200, margin: '0 auto', padding: '8px 18px 48px', display: 'flex', flexWrap: 'wrap', gap: '40px 72px', alignItems: 'flex-start' }}>
        <form className="col" style={{ flex: '999 1 min(560px, 100%)', minWidth: 0, gap: 28 }} onSubmit={(e) => { e.preventDefault(); if (step < 6) forward(); else submit(); }}>
          <div><p style={{ fontWeight: 600 }}>Step {step} of 6</p><div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 6 }}>{TITLES.map((t, i) => <button key={t} type="button" aria-label={`Step ${i + 1}, ${t}`} aria-current={i + 1 === step ? 'step' : undefined} disabled={i + 1 > step} onClick={() => go(i + 1)} style={{ height: 44, padding: '18px 0', border: 0, background: 'transparent', opacity: 1 }}><span style={{ display: 'block', height: 8, borderRadius: 9, background: i < step ? 'var(--brand)' : 'var(--line)' }} /></button>)}</div></div>

          {step === 1 && <>
            {heading('Tell us about your home', 'Six short steps to a price. No phone number needed until you want a visit.')}
            <div className="fields"><Field label="PIN code" inputMode="numeric" autoComplete="postal-code" maxLength={6} {...type('pin')} error={err('pin')} /><Field label="Street and area" autoComplete="street-address" {...type('address')} error={err('address')} /></div>
            <Chips label="What kind of home is it?" options={CHOICES.homeType} value={f.homeType} onPick={pick('homeType')} />
            <Chips label="Do you own it?" hint="If you rent, the owner needs to agree before we install." options={CHOICES.owner} value={f.owner} onPick={pick('owner')} />
            <Chips label="Who can use the roof?" options={CHOICES.roofAccess} value={f.roofAccess} onPick={pick('roofAccess')} />
            <Chips label="Is there already solar on the roof?" options={CHOICES.existingSolar} value={f.existingSolar} onPick={pick('existingSolar')} />
          </>}

          {step === 2 && <>
            {heading('Add your electricity bill', 'Upload it and we fill in the details, or type them yourself.')}
            <label className="col" style={{ border: '2px dashed var(--mute)', borderRadius: 24, minHeight: 110, alignItems: 'center', justifyContent: 'center', gap: 6, fontWeight: 600, cursor: 'pointer', padding: 16, textAlign: 'center' }}>
              <Icon name="up" size={28} />{act.busy ? 'Reading your bill…' : 'Choose a photo or PDF of your bill'}
              <span className="mute small" style={{ fontWeight: 400 }}>Google Gemini reads it. We don&rsquo;t keep the file.</span>
              <input type="file" className="sr" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={act.busy} onChange={(e) => { readBill(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {note && <p role="status" className="good">{note}</p>}
            <div className="fields">
              <Field label="Electricity company" {...type('discom')} error={err('profile.discom')} /><Field label="Consumer number" inputMode="numeric" hint="On the top of the bill. Not the meter number." {...type('consumerNumber')} error={err('profile.consumerNumber')} />
              <Field label="Name on the bill" {...type('nameOnBill')} error={err('profile.nameOnBill')} /><Field label="Sanctioned load, in kW" inputMode="decimal" hint="The most your connection allows" {...type('load')} error={err('profile.sanctionedLoadKw')} />
              <Field label="Units used, monthly average" inputMode="numeric" value={f.units} onChange={(e) => { set({ units: e.target.value }); setBill(Number(e.target.value) > 0 ? String(homeBill(Number(e.target.value), MSEDCL_HOME_2026)) : ''); }} error={err('monthlyUnits')} />
              <Field label="Or your usual bill, in ₹" inputMode="numeric" hint="We work out the units from this" value={bill} onChange={(e) => { setBill(e.target.value); const n = Number(e.target.value); if (n > 0) set({ units: String(unitsFromBill(n, MSEDCL_HOME_2026)) }); }} />
            </div>
            <Chips label="Connection type" options={CHOICES.phase} value={f.phase} onPick={pick('phase')} />
            <Chips label="Any unpaid electricity bills?" hint="Unpaid bills can hold up the grid connection." options={CHOICES.unpaidBills} value={f.unpaidBills} onPick={pick('unpaidBills')} />
          </>}

          {step === 3 && <>
            {heading('How do you use power?', "This helps us size the system for your days, not an average home's.")}
            <Chips label="Is someone home during the day?" options={CHOICES.homeInDay} value={f.homeInDay} onPick={pick('homeInDay')} /><Chips label="How many ACs?" options={CHOICES.acs} value={f.acs} onPick={pick('acs')} /><Chips label="How often does the power go out?" options={CHOICES.powerCuts} value={f.powerCuts} onPick={pick('powerCuts')} />
            <Chips<string> label="Anything new in the next two years?" hint="Pick all that apply." options={CHOICES.planned} value={f.planned} onPick={(v) => set({ planned: v === 'Nothing planned' ? (f.planned.includes(v) ? [] : [v]) : f.planned.includes(v) ? f.planned.filter((x) => x !== v) : [...f.planned.filter((x) => x !== 'Nothing planned'), v] })} />
            <Chips label="What matters most to you?" options={CHOICES.goal} value={f.goal} onPick={pick('goal')} />
          </>}

          {step === 4 && <>
            {heading('What would you like?', f.goal === 'Backup power' || f.powerCuts !== 'Rarely' ? 'You told us about power cuts, so a battery is worth a look.' : 'Pick one or more. From your answers, solar alone is a good place to start.')}
            <Chips label="Services" hint="Solar and battery are priced now. We price the others after the visit." options={SERVICES} value={f.services} error={err('services')} onPick={(v) => { const on = f.services.includes(v); set({ services: on ? f.services.filter((x) => x !== v) : [...f.services, v], ...(v === 'Battery' ? { backup: on ? 0 : 5 } : {}) }); }} />
            <Chips label="What should stay on in a power cut?" hint="Without a battery, solar switches off in a power cut for safety." options={BACKUP_KWH} value={f.backup} show={(v) => CHOICES.backup[BACKUP_KWH.indexOf(v)]} onPick={(v) => set({ backup: v, services: v ? [...new Set<Service>([...f.services, 'Battery'])] : f.services.filter((x) => x !== 'Battery') })} />
            <Chips label="How long would you be happy to commit?" hint="Longer costs less each month. You can change this later." options={LOCK_INS} value={f.months} show={years} onPick={(v) => set({ months: v })} />
          </>}

          {step === 5 && <>
            {heading('Show us the site', 'Photos of the roof and meter save the engineer a second trip. Stay off sloping or unsafe roofs.')}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(250px,100%),1fr))', gap: 14 }}>{SHOTS.map(([k, t, d]) => { const p = photos[k]; return (
              <label key={k} className="col" style={{ border: `2px ${p ? 'solid var(--teal)' : 'dashed var(--mute)'}`, borderRadius: 22, padding: 22, minHeight: 150, gap: 8, cursor: 'pointer' }}>
                {p ? <img src={`data:${p.mime};base64,${p.data}`} alt="" style={{ height: 90, borderRadius: 12, objectFit: 'cover' }} /> : <Icon name="cam" size={30} />}<strong style={{ fontSize: 20 }}>{t}</strong><span className="mute">{p ? 'Added. Choose again to replace it.' : d}</span>
                <input type="file" className="sr" accept="image/*" onChange={(e) => { addPhoto(k, e.target.files?.[0]); e.target.value = ''; }} />
              </label>); })}</div>
            <p className="mute">No photos to hand? Carry on and add them later from your account.</p>
          </>}

          {step === 6 && <>
            {heading('Book your free visit', 'An engineer measures up, checks the wiring and answers questions. It takes about an hour.')}
            <Chips label="Pick a day" options={ready ? nextDays(2, 6) : []} value={f.visitDay} show={longDate} onPick={(v) => set({ visitDay: v })} error={err('visitDay')} /><Chips label="Pick a time" options={SLOTS} value={f.visitSlot} onPick={pick('visitSlot')} />
            <div className="fields"><Field label="Your name" autoComplete="name" {...type('name')} error={err('name')} /><Field label="Mobile number" type="tel" autoComplete="tel" {...type('phone')} error={err('phone')} /><Field label="Email" type="email" autoComplete="email" {...type('email')} error={err('email')} /><Field label="Choose a password" type="password" autoComplete="new-password" hint="At least 8 characters. You use it to follow your visit and plan." value={password} onChange={(e) => { setPassword(e.target.value); setErrors({}); }} error={err('password')} /></div>
            <Chips label="Which language should the engineer speak?" options={CHOICES.language} value={f.language} onPick={pick('language')} />
            <div><label className="check"><input type="checkbox" checked={f.consent} onChange={(e) => set({ consent: e.target.checked })} /><span>You can contact me about this visit by phone and WhatsApp</span></label>{err('contactConsent') && <p className="bad small" role="alert">{err('contactConsent')}</p>}</div>
          </>}

          {act.message}
          <div className="actbar" style={{ borderTop: '1px solid var(--line)' }}>{step > 1 && <button type="button" className="b2" onClick={() => go(step - 1)}>Back</button>}<button className="b1" disabled={act.busy}>{step < 6 ? NEXT[step - 1] : act.busy ? 'Booking…' : 'Book my visit'}</button>{guess && <p className="only-s small" style={{ flexDirection: 'column', lineHeight: 1.25, textAlign: 'right' }}><strong>{inr(guess.feeLow)}+</strong><span className="mute">a month</span></p>}</div>
        </form>
        <aside className="col" style={{ flex: '1 1 min(330px, 100%)', gap: 22 }}>
          <section className="panel tint col" style={{ gap: 8 }} aria-live="polite">
            <h2>Your estimate so far</h2>
            {guess ? <><p style={{ fontSize: 36, fontWeight: 600, lineHeight: 1.1 }}>{inr(guess.feeLow)} to {inr(guess.feeHigh)}</p><p>a month for {guess.systemKw} kW solar{f.backup ? ` and a ${f.backup} kWh battery` : ''}, for {years(f.months)}</p>
              <p style={{ fontWeight: 600, marginTop: 8, color: saving >= 100 ? 'var(--teal)' : undefined }}>{saving >= 100 ? `About ${inr(saving)} a month less than today` : saving <= -100 ? `About ${inr(-saving)} a month more than today${f.backup ? ', for backup power' : ''}` : 'About the same as you pay today'}</p><p className="mute small">Includes GST and repairs. The visit confirms the final price.</p></>
              : <><p style={{ fontSize: 32, fontWeight: 600, lineHeight: 1.1 }}>{f.existingSolar === 'Yes' ? 'Needs a visit' : !f.services.includes('Solar') ? 'Priced after the visit' : units > 0 ? 'Too little use for solar' : 'Add your bill'}</p><p>{f.existingSolar === 'Yes' ? 'We check existing panels first.' : !f.services.includes('Solar') ? 'We price cooling and EV charging once we have seen the site.' : units > 0 ? 'At this level a subscription would cost more than it saves. Cooling may suit you better.' : 'Your price appears as soon as we know your use.'}</p></>}
          </section>
          <section className="col" style={{ gap: 8 }}><h2 style={{ fontSize: 21 }}>What we ask for later, and why</h2><p><strong>After you accept a plan:</strong> your PAN, for the agreement.</p>{f.owner === 'Jointly' && <p><strong>You share the home:</strong> we need a consent note from the other owners.</p>}<p className="mute">We never ask for these to give you a price.</p></section>
        </aside>
      </main>
    </>
  );
}
