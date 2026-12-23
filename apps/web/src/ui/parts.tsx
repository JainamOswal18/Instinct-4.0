'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { api, ApiFail, refresh, shortDate, useApi, type Me, forget } from '@/lib/api';
import { Icon, Logo } from './icons';

export function Brand({ href = '/' }: { href?: string }) {
  return <Link href={href} className="brandmark"><Logo />EaaS Nexus</Link>;
}

/** True on phone widths, for drawings that need a different shape and not only a smaller one. */
export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const m = matchMedia('(max-width: 700px)');
    const read = () => setNarrow(m.matches);
    read();
    m.addEventListener('change', read);
    return () => m.removeEventListener('change', read);
  }, []);
  return narrow;
}

export function ThemeButton() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === 'dark'), []);
  return (
    <button type="button" className="ib" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => {
      const next = !dark;
      setDark(next);
      if (next) document.documentElement.dataset.theme = 'dark';
      else delete document.documentElement.dataset.theme;
      try { localStorage.theme = next ? 'dark' : 'light'; } catch {}
      window.dispatchEvent(new Event('themechange'));
    }}><Icon name="sun" /></button>
  );
}

/** A pop-down that closes on Escape, on a click outside, and after choosing something. */
export function Menu({ label, button, children }: { label: string; button: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      if (!ref.current?.open) return;
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', close); };
  }, []);
  return (
    <details className="menu" ref={ref}>
      <summary aria-label={label}>{button}</summary>
      <div onClick={(e) => { if ((e.target as HTMLElement).closest('a,button') && ref.current) ref.current.open = false; }}>{children}</div>
    </details>
  );
}

export function TopRight({ me, children }: { me: Me; children?: ReactNode }) {
  const router = useRouter();
  return (
    <div className="row" style={{ gap: 2, marginLeft: 'auto', flexWrap: 'nowrap' }}>
      <Menu label={me.unread ? `Notifications, ${me.unread} new` : 'Notifications'} button={<span className="ib"><Icon name="bell" />{me.unread > 0 && <span style={{ position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: '50%', background: 'var(--sun)' }} />}</span>}>
        <div className="between" style={{ padding: '4px 8px', alignItems: 'center' }}><strong>Notifications</strong>{me.unread > 0 && <button type="button" className="link" onClick={() => api('/me/read', 'POST').then(refresh)}>Mark all read</button>}</div>
        {me.notifications.length === 0 && <p className="mute" style={{ padding: 8 }}>Nothing yet.</p>}
        {me.notifications.slice(0, 12).map((n) => (
          <Link key={n.id} href={n.link ?? '#'} className="item" style={{ padding: 8, alignItems: 'flex-start' }}>
            <span><strong>{n.title}</strong><br /><span className="small">{n.body}</span><br /><span className="mute small">{shortDate(n.at)}{n.read ? '' : ', new'}</span></span>
          </Link>
        ))}
      </Menu>
      <ThemeButton />
      <Menu label="Account menu" button={<span className="ib"><span className="avatar">{me.user.name[0]}</span></span>}>
        <p style={{ padding: '8px 14px 12px' }}><strong>{me.user.name}</strong><br /><span className="mute small">{me.user.email}</span></p>
        {children}
        <button type="button" className="nav" style={{ width: '100%', borderTop: '1px solid var(--line)', borderRadius: 0 }} onClick={async () => {
          await api('/logout', 'POST').catch(() => {});
          await forget();
          router.push('/login');
        }}>Sign out</button>
      </Menu>
    </div>
  );
}

/** Sends people to sign in, or to their own part of the app. Null until we know who they are. */
export function useMe(allowed: 'customer' | 'ops'): { me: Me | null; error?: ApiFail } {
  const router = useRouter();
  const { data, error } = useApi<Me>('/me', { refreshInterval: 20_000 });
  const mine = data && (allowed === 'customer' ? data.user.role === 'CUSTOMER' : data.user.role === 'OPERATIONS' || data.user.role === 'ADMIN');
  useEffect(() => {
    if (error?.code === 'SIGN_IN') router.replace('/login');
    else if (data && !mine) router.replace(homeOf(data.user.role));
  }, [data, error, mine, router]);
  return { me: mine ? data : null, error: error?.code === 'SIGN_IN' ? undefined : error };
}
export const homeOf = (role: string) => (role === 'CUSTOMER' ? '/app' : role === 'ENGINEER' ? '/engineer' : '/ops');

export function Chips<T extends string | number>({ label, hint, options, value, onPick, show = String, error }: { label: string; hint?: string; options: readonly T[]; value: T | readonly T[]; onPick: (v: T) => void; show?: (v: T) => string; error?: string }) {
  const on = (o: T) => (Array.isArray(value) ? value.includes(o) : value === o);
  return (
    <fieldset>
      <legend>{label}</legend>
      {hint && <p className="mute small">{hint}</p>}
      <div className="chips">{options.map((o) => <button key={o} type="button" className="chip" aria-pressed={on(o)} onClick={() => onPick(o)}>{show(o)}</button>)}</div>
      {error && <p className="bad small" role="alert">{error}</p>}
    </fieldset>
  );
}

export function Field({ label, hint, error, ...input }: { label: string; hint?: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="f" aria-invalid={Boolean(error)} aria-describedby={hint || error ? `${id}h` : undefined} {...input} />
      {(error || hint) && <small id={`${id}h`} className={error ? 'bad' : ''}>{error || hint}</small>}
    </div>
  );
}

export function Area({ label, value, onChange, error, rows = 4 }: { label: string; value: string; onChange: (v: string) => void; error?: string; rows?: number }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label><textarea id={id} className="f" rows={rows} value={value} aria-invalid={Boolean(error)} onChange={(e) => onChange(e.target.value)} />{error && <small className="bad">{error}</small>}</div>;
}

/** Runs an action once at a time and keeps its error in plain words next to the button. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiFail | Error | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await work();
      await refresh();
      return true;
    } catch (e) {
      setError(e as Error);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const fields = error instanceof ApiFail ? error.fields : {};
  return { busy, run, fields, clear: () => setError(null), message: error && <p role="alert" className="bad" style={{ fontWeight: 600 }}>{error.message}</p> };
}

export function Wait({ error }: { error?: Error }) {
  return <div className="wrap"><p role="status" className={error ? 'bad' : 'mute'}>{error ? error.message : 'Loading…'}</p>{error && <button type="button" className="b2" style={{ marginTop: 12 }} onClick={() => refresh()}>Try again</button>}</div>;
}

/** Shown over the last known figures when they have stopped updating. */
export const Stale = ({ error }: { error?: Error }) => (error ? <p role="status" className="sunt" style={{ padding: '10px 18px', textAlign: 'center' }}>Not updating. {error.message}</p> : null);

export function Dialog({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open && ref.current?.open) ref.current.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}>
      {open && <div className="col" style={{ gap: 16 }}><div className="between" style={{ alignItems: 'center' }}><h2>{title}</h2><button type="button" className="link" onClick={onClose}>Close</button></div>{children}</div>}
    </dialog>
  );
}
