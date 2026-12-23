'use client';
import { useState, type ReactNode } from 'react';
import { CHOICES } from '@eaas/contract';
import { api, monthYear, shortDate } from '@/lib/api';
import { Chips, Dialog, Field, useAction } from '@/ui/parts';
import { AskButton, useSite } from '@/ui/site';

export default function Profile() {
  const { site, me } = useSite();
  const act = useAction();
  const { user } = me;
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [language, setLanguage] = useState(user.language);
  const p = site.profile;
  return (
    <div className="wrap col" style={{ gap: 36 }}>
      <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}><span aria-hidden="true" className="avatar" style={{ width: 76, height: 76, fontSize: 34 }}>{user.name[0]}</span><div><h1>{user.name}</h1><p className="mute">With us since {monthYear(user.createdAt)}</p></div></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(360px,100%),1fr))', gap: '40px 64px' }}>
        <Group title="Contact" action={<button type="button" className="link" onClick={() => setOpen(true)}>Edit</button>} rows={[['Mobile', user.phone ?? 'Not given'], ['Email', user.email], ['Language', user.language]]} />
        <Group title="Your home" action={<AskButton kind="Change" className="link" label="Request a change" />} rows={[['Address', `${site.address}, ${site.pin}`], ['Home type', p.homeType], ['Owned', p.owner], ['Roof used by', p.roofAccess]]} />
        <Group title="Electricity connection" action={<AskButton kind="Change" className="link" label="Request a change" />} rows={[['Company', p.discom], ['Consumer number', p.consumerNumber], ['Name on bill', p.nameOnBill], ['Sanctioned load', `${p.sanctionedLoadKw} kW, ${p.phase.toLowerCase()}`], ['Normal use', `${site.monthlyUnits} units a month`]]} />
        <Group title="Identity" rows={site.identity ? [['PAN', `Ends in ${site.identity.panLast4}`], ['Given', shortDate(site.identity.givenAt)]] : [['PAN', 'Asked for when you accept a plan']]} />
        <section><h2 style={{ borderBottom: '2px solid var(--ink)', minHeight: 48, display: 'flex', alignItems: 'center' }}>Payment</h2><Toggle on={Boolean(user.prefs.autopay)} name="autopay" label="Autopay" hint="Pay each bill the day it arrives" /></section>
        <section><h2 style={{ borderBottom: '2px solid var(--ink)', minHeight: 48, display: 'flex', alignItems: 'center' }}>Privacy</h2><p style={{ padding: '12px 0' }}>We use your meter data to run your service and work out your bills. Your engineer sees your home&rsquo;s photos and answers while a visit is assigned to them.</p><AskButton kind="Change" className="link" title="Download or delete my data" label="Ask to download or delete my data" text="Please " /></section>
      </div>
      <Dialog title="Edit contact details" open={open} onClose={() => setOpen(false)}><Field label="Mobile number" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={act.fields.phone} /><Chips label="Language" options={CHOICES.language} value={language} onPick={setLanguage} />{act.message}<button type="button" className="b1" disabled={act.busy} onClick={() => act.run(() => api('/me', 'PATCH', { phone, language })).then((ok) => ok && setOpen(false))}>Save</button></Dialog>
    </div>
  );
}

/** Defined outside the page so a background refresh never closes an open form. */
function Toggle({ on, name, label, hint }: { on: boolean; name: string; label: string; hint: string }) {
  const act = useAction();
  return (
    <div style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
      <label className="check"><input type="checkbox" checked={on} disabled={act.busy} onChange={(e) => act.run(() => api('/me', 'PATCH', { [name]: e.target.checked }))} /><span><strong>{label}</strong><br /><span className="mute small">{hint}</span></span></label>
      {act.message}
    </div>
  );
}

function Group({ title, action, rows }: { title: string; action?: ReactNode; rows: [string, string][] }) {
  return (
    <section>
      <div className="between" style={{ alignItems: 'center', borderBottom: '2px solid var(--ink)', minHeight: 48 }}><h2>{title}</h2>{action}</div>
      <dl>{rows.map(([k, v]) => <div key={k} className="kv"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  );
}
