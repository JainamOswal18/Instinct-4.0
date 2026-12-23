import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, inr, monthName, shortDate, useApi, type Invoice } from '@/lib/api';
import { useSite } from '@/lib/site';
import { Box, Button, Pick, Row, Screen, T, useAction, useTheme } from '@/lib/ui';

const nameOf = (i: Invoice) => (i.lines[0]?.label === 'Early exit fee' ? 'Exit fee' : i.periodStart ? `${monthName(i.periodStart)} bill` : 'First month');
const METHODS = ['UPI', 'Card', 'Net banking'] as const;

export default function Bills() {
  const { site, me, reload } = useSite();
  const { c } = useTheme();
  const act = useAction();
  const auto = useAction();
  const { data, error, load } = useApi<{ invoices: Invoice[] }>(site.contract ? `/sites/${site.id}/invoices` : null, 30_000);
  const [chosen, setChosen] = useState<string | null>(null);
  const [method, setMethod] = useState<(typeof METHODS)[number]>('UPI');
  const [paying, setPaying] = useState(false);
  const [result, setResult] = useState('');
  if (!site.contract || !data) return <Screen refresh={load}><T head size={32} w={600}>Bills</T><T color={error ? 'bad' : 'mute'}>{error?.message ?? (site.contract ? 'Loading…' : 'Your first bill appears when you accept a plan.')}</T></Screen>;
  const bill = data.invoices.find((i) => i.id === chosen) ?? data.invoices.filter((i) => !i.paidAt).at(-1) ?? data.invoices[0];
  const autopay = Boolean(me.user.prefs.autopay);
  const pay = (ok: boolean) => act.run(async () => {
    const { paymentId } = await api<{ paymentId: string }>(`/invoices/${bill.id}/pay`, 'POST', { method });
    const { paid } = await api<{ paid: boolean }>(`/payments/${paymentId}/finish`, 'POST', { ok });
    setResult(paid ? 'Payment received.' : 'The payment did not go through. Nothing was taken.');
    if (paid) { setPaying(false); setChosen(bill.id); await Promise.all([load(), reload()]); }
  });
  return (
    <Screen refresh={load}>
      <T head size={32} w={600}>{nameOf(bill)}</T>
      <View style={{ gap: 8 }}>{bill.lines.map((l) => <Row key={l.label} style={{ justifyContent: 'space-between' }}><T>{l.label}</T><T>{inr(l.amount)}</T></Row>)}<Row style={{ justifyContent: 'space-between', borderTopWidth: 2, borderColor: c.ink, paddingTop: 12 }}><T size={21} w={600}>{bill.paidAt ? `Paid ${shortDate(bill.paidAt)}` : `Due ${shortDate(bill.dueAt)}`}</T><T size={24} w={600}>{inr(bill.total)}</T></Row></View>
      {result ? <T w={600} color={result.startsWith('Payment') ? 'teal' : 'bad'}>{result}</T> : null}
      {!bill.paidAt && site.status !== 'CANCELLED' && (!paying ? <Button label={`Pay ${inr(bill.total)}`} onPress={() => { setPaying(true); setResult(''); }} /> : <Box tone="sunt" style={{ gap: 14 }}><T w={600}>Test payment. No real money moves.</T><Pick label="Pay with" options={METHODS} value={method} onPick={setMethod} />{act.message}<Button label={`Pay ${inr(bill.total)}`} busy={act.busy} onPress={() => pay(true)} /><Button quiet label="Test a failed payment" off={act.busy} onPress={() => pay(false)} /></Box>)}
      {site.status === 'CANCELLED' && <T>{bill.paidAt ? 'This plan was cancelled. We refund this payment.' : 'This plan was cancelled, so there is nothing to pay.'}</T>}
      {!['ENDED', 'CANCELLED'].includes(site.status) && <Box tone="tint"><T size={20} w={600}>{autopay ? 'Autopay is on' : 'Pay automatically'}</T><T>{autopay ? 'New bills are paid the day they arrive. This is a test payment.' : 'We take the exact bill amount the day it arrives.'}</T>{auto.message}<Button quiet label={autopay ? 'Turn off' : 'Set up autopay'} busy={auto.busy} onPress={() => auto.run(() => api('/me', 'PATCH', { autopay: !autopay })).then(reload)} /></Box>}
      <View><T head size={22} w={600}>All bills</T>{data.invoices.map((i) => <Pressable key={i.id} accessibilityRole="button" onPress={() => { setChosen(i.id); setPaying(false); setResult(''); }} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 60, borderBottomWidth: 1, borderColor: c.line }}><View><T w={600}>{nameOf(i)}</T><T size={16} color="mute">{i.paidAt ? `Paid ${shortDate(i.paidAt)}` : `Due ${shortDate(i.dueAt)}`}</T></View><T w={600}>{inr(i.total)}</T></Pressable>)}</View>
    </Screen>
  );
}
