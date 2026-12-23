'use client';
import { useState } from 'react';
import { api, shortDate, time, type Ticket } from '@/lib/api';
import { useAction } from './parts';

export const pill = (s: Ticket['status']) => (s === 'Fixed' ? 'pill ok' : s === 'Open' ? 'pill wait' : 'pill');

/** One request with its messages. Used by customers and by operations. */
export function Thread({ ticket: t, staff, open }: { ticket: Ticket; staff?: boolean; open?: boolean }) {
  const act = useAction();
  const [body, setBody] = useState('');
  return (
    <details open={open} style={{ borderBottom: '1px solid var(--line)' }}>
      <summary className="between" style={{ cursor: 'pointer', padding: '14px 0', alignItems: 'center' }}><span><strong>{t.title}</strong><br /><span className="mute small">{staff ? `${t.customer}, ${t.address}. ` : ''}{t.automatic ? 'Found by our checks' : t.kind}, {shortDate(t.createdAt)}</span></span><span className={pill(t.status)}>{t.status}</span></summary>
      <div className="col" style={{ gap: 12, padding: '4px 0 18px' }}>
        {t.messages.map((m) => <div key={m.id} className={m.mine ? 'tint' : 'soft'} style={{ borderRadius: 18, padding: '12px 16px', maxWidth: '90%', alignSelf: m.mine ? 'flex-end' : 'flex-start' }}><p className="small mute">{m.from}, {shortDate(m.at)} {time(m.at)}</p><p style={{ whiteSpace: 'pre-wrap' }}>{m.body}</p></div>)}
        <form className="row" style={{ gap: 10 }} onSubmit={(e) => { e.preventDefault(); act.run(() => api(`/tickets/${t.id}/messages`, 'POST', { body })).then((ok) => ok && setBody('')); }}><input className="f" aria-label={`Reply about ${t.title}`} placeholder="Write a reply" style={{ flex: '1 1 220px', width: 'auto', marginTop: 0 }} value={body} onChange={(e) => setBody(e.target.value)} /><button className="b2" disabled={act.busy || !body.trim()}>Send</button></form>
        {staff && !(t.automatic && t.status === 'Fixed') && <div className="chips" role="group" aria-label="Status">{(['Open', 'Working on it', 'Fixed'] as const).map((s) => <button key={s} type="button" className="chip" aria-pressed={t.status === s} disabled={act.busy} onClick={() => act.run(() => api(`/tickets/${t.id}`, 'PATCH', { status: s }))}>{s}</button>)}</div>}{act.message}
      </div>
    </details>
  );
}
