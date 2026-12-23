'use client';
import { useState } from 'react';
import { api, useApi, type Me } from '@/lib/api';
import { Chips, Dialog, Field, useAction, useNarrow, Wait } from '@/ui/parts';

interface Person { id: string; name: string; email: string; phone: string; role: 'ENGINEER' | 'OPERATIONS' | 'ADMIN'; booked: number }
const ROLE = { ENGINEER: 'Engineer', OPERATIONS: 'Operations', ADMIN: 'Admin' };
const EMPTY = { name: '', email: '', phone: '', password: '' };

export default function Team() {
  const act = useAction();
  const narrow = useNarrow();
  const { data: me } = useApi<Me>('/me');
  const { data, error } = useApi<{ staff: Person[] }>('/ops/staff');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [role, setRole] = useState<'ENGINEER' | 'OPERATIONS'>('ENGINEER');
  if (!data) return <Wait error={error} />;
  const field = (k: keyof typeof EMPTY) => ({ value: form[k], onChange: (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value }), error: act.fields[k] });
  return (
    <div className="col" style={{ gap: 28 }}>
      <div className="row between" style={{ gap: 16, alignItems: 'flex-end' }}><div><h1>Team</h1><p className="mute" style={{ marginTop: 6 }}>Engineers do visits in the phone app. Operations price plans and book work here.</p></div>{me?.user.role === 'ADMIN' && <button type="button" className="b1" onClick={() => { setForm(EMPTY); setOpen(true); }}>Add a person</button>}</div>
      <div className="scroll"><table className="stack" style={{ minWidth: 620 }}><thead><tr><th scope="col">Name</th><th scope="col">Role</th><th scope="col">Contact</th><th scope="col" className="n">Visits booked</th></tr></thead>
        <tbody>{data.staff.map((p) => <tr key={p.id}><th scope="row">{p.name}</th><td style={{ gridArea: '1 / 2' }}>{ROLE[p.role]}{narrow && p.role === 'ENGINEER' && `, ${p.booked} booked`}</td><td className="mute" style={{ gridArea: '2 / 1 / 3 / 3', overflowWrap: 'anywhere' }}>{p.email}<br />{p.phone}</td><td className="n hide-s">{p.role === 'ENGINEER' ? p.booked : ''}</td></tr>)}</tbody></table></div>
      <Dialog title="Add a person" open={open} onClose={() => setOpen(false)}>
        <form className="col" style={{ gap: 16 }} onSubmit={(e) => { e.preventDefault(); act.run(() => api('/ops/staff', 'POST', { ...form, role })).then((ok) => ok && setOpen(false)); }}>
          <Chips label="Role" options={['ENGINEER', 'OPERATIONS'] as const} value={role} show={(r) => ROLE[r]} onPick={setRole} />
          <Field label="Name" autoComplete="off" required {...field('name')} />
          <Field label="Work email" type="email" autoComplete="off" required {...field('email')} />
          <Field label="Mobile" type="tel" autoComplete="off" required {...field('phone')} />
          <Field label="First password" type="password" autoComplete="new-password" required hint="Tell them this yourself. We don’t send it." {...field('password')} />
          {act.message}<button className="b1" disabled={act.busy}>{act.busy ? 'Adding…' : 'Add to the team'}</button>
        </form>
      </Dialog>
    </div>
  );
}
