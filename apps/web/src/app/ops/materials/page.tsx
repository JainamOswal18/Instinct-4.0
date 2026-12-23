'use client';
import { useState } from 'react';
import type { PricingPolicy } from '@eaas/pricing';
import { api, inr, shortDate, useApi, type Me } from '@/lib/api';
import { Dialog, Field, useAction, Wait } from '@/ui/parts';

interface Item { sku: string; label: string; unitCost: number; usefulLifeYears: number | null; updatedAt: string }
const RULES: [keyof PricingPolicy, string, boolean][] = [['annualFinanceRate', 'Finance cost, % a year', true], ['marginRate', 'Margin on equipment, %', true], ['annualUpkeepRate', 'Upkeep, % of equipment a year', true], ['monthlyServiceCost', 'Monitoring and support, ₹ a month', false], ['removalCost', 'Taking equipment down, ₹', false]];

export default function Materials() {
  const act = useAction();
  const { data: me } = useApi<Me>('/me');
  const { data, error } = useApi<{ materials: Item[]; policy: PricingPolicy }>('/ops/materials');
  const [edit, setEdit] = useState<Item | null>(null);
  const [cost, setCost] = useState('');
  const [rules, setRules] = useState<Record<string, string> | null>(null);
  if (!data) return <Wait error={error} />;
  const admin = me?.user.role === 'ADMIN';
  const show = (k: keyof PricingPolicy, pc: boolean) => String(Math.round((data.policy[k] as number) * (pc ? 100 : 1) * 100) / 100);
  return (
    <div className="col" style={{ gap: 32 }}>
      <div><h1>Materials and prices</h1><p className="mute" style={{ marginTop: 6, maxWidth: '44em' }}>New plans use these costs. Plans already sent or signed keep the costs they were made with. {admin ? '' : 'Only an admin can change them.'}</p></div>
      <p className="panel sunt" style={{ padding: '14px 20px' }}>These are starting assumptions. Replace them with supplier quotes before quoting a real customer.</p>
      <div className="row" style={{ gap: '40px 64px', alignItems: 'flex-start' }}>
        <section style={{ flex: '2 1 min(480px, 100%)', minWidth: 0 }}><div className="scroll"><table className="stack" style={{ minWidth: 520 }}><thead><tr><th scope="col">Item</th><th scope="col" className="n">Life</th><th scope="col" className="n">Unit cost</th><th scope="col">Updated</th>{admin && <th><span className="sr">Change</span></th>}</tr></thead><tbody>{data.materials.map((m) => <tr key={m.sku}><th scope="row">{m.label}</th><td className="n mute" style={{ gridArea: '2 / 1', justifySelf: 'start' }}>{m.usefulLifeYears ?? data.policy.usefulLifeYears} years</td><td className="n" style={{ gridArea: '1 / 2' }}>{inr(m.unitCost)}</td><td className="r mute hide-s">{shortDate(m.updatedAt)}</td>{admin && <td className="n" style={{ gridArea: '2 / 2' }}><button type="button" className="link" aria-label={`Change ${m.label}`} onClick={() => { setEdit(m); setCost(String(m.unitCost)); }}>Change</button></td>}</tr>)}</tbody></table></div></section>
        <section style={{ flex: '1 1 min(300px, 100%)' }}><div className="between" style={{ alignItems: 'center' }}><h2>Pricing rules</h2>{admin && <button type="button" className="link" onClick={() => setRules(Object.fromEntries(RULES.map(([k, , pc]) => [k, show(k, pc)])))}>Change</button>}</div><dl>{RULES.map(([k, t, pc]) => <div key={k} className="kv"><dt>{t}</dt><dd>{show(k, pc)}</dd></div>)}</dl></section>
      </div>
      <Dialog title={edit?.label ?? ''} open={Boolean(edit)} onClose={() => setEdit(null)}><Field label="Unit cost, in ₹" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} error={act.fields.unitCost} />{act.message}<button type="button" className="b1" disabled={act.busy || !(Number(cost) > 0)} onClick={() => act.run(() => api(`/ops/materials/${edit!.sku}`, 'PUT', { unitCost: Number(cost) })).then((ok) => ok && setEdit(null))}>Save the cost</button></Dialog>
      <Dialog title="Pricing rules" open={Boolean(rules)} onClose={() => setRules(null)}>{rules && RULES.map(([k, t]) => <Field key={k} label={t} inputMode="decimal" value={rules[k]} onChange={(e) => setRules({ ...rules, [k]: e.target.value })} error={act.fields[k]} />)}{act.message}<button type="button" className="b1" disabled={act.busy || !rules || RULES.some(([k]) => rules[k].trim() === '' || !Number.isFinite(Number(rules[k])))} onClick={() => act.run(() => api('/ops/policy', 'PUT', Object.fromEntries(RULES.map(([k, , pc]) => [k, Number(rules![k]) / (pc ? 100 : 1)])))).then((ok) => ok && setRules(null))}>Save the rules</button></Dialog>
    </div>
  );
}
