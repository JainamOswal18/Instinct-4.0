'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Role } from '@eaas/contract';
import { api, forget } from '@/lib/api';
import { Brand, Field, homeOf, ThemeButton, useAction } from '@/ui/parts';

export default function Login() {
  const router = useRouter();
  const act = useAction();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <main style={{ maxWidth: 460, margin: '0 auto', padding: '16px 18px 64px' }}>
      <div className="between" style={{ alignItems: 'center' }}><Brand /><ThemeButton /></div>
      <form className="col" style={{ gap: 20, marginTop: 64 }} onSubmit={(e) => {
        e.preventDefault();
        act.run(async () => {
          const { role } = await api<{ role: Role }>('/login', 'POST', { email, password });
          await forget();
          router.replace(homeOf(role));
        });
      }}>
        <h1>Sign in</h1>
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={act.fields.email} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} error={act.fields.password} />
        {act.message}
        <button className="b1" disabled={act.busy}>{act.busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="mute">New here? <Link href="/start">Get an estimate first</Link></p>
      </form>
    </main>
  );
}
