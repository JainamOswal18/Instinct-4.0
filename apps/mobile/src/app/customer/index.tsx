import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import type { Status } from '@eaas/contract';
import { api, inr, longDate, nextDays, monthName, shortDate, useApi, type Invoice, type Live, type Site } from '@/lib/api';
import { Icon, Logo } from '@/lib/icons';
import { takePhoto } from '@/lib/photo';
import { isRunning, systemName, useSite } from '@/lib/site';
import { Box, Button, Input, Pick, Row, Screen, T, useAction, useTheme, Wait } from '@/lib/ui';

export default function Home() {
  const { site } = useSite();
  if (isRunning(site)) return <Running />;
  if (site.status === 'ENDED') return <Ended />;
  return site.status === 'PLAN_SENT' && site.plan ? <Review /> : <Journey />;
}
const Old = () => (useSite().old ? <T size={16} color="mute">No connection. Showing what we last saved.</T> : null);

function Ended() {
  const { site, reload } = useSite();
  const { data: money } = useApi<{ invoices: Invoice[] }>(`/sites/${site.id}/invoices`, 30_000);
  const owed = money?.invoices.filter((i) => !i.paidAt).reduce((n, i) => n + i.total, 0) ?? 0;
  return (
    <Screen refresh={reload}>
      <Old />
      <T head size={32} w={600}>Your plan has ended</T>
      <T>It ended on {longDate(site.contract!.endedAt!)}. We call you to agree a day to take the equipment away, and your home runs on the grid as it did before.</T>
      {owed > 0 ? <Box tone="tint" style={{ gap: 12 }}><T w={600}>Left to pay</T><T size={30} w={600}>{inr(owed)}</T><Button label="See my bills" onPress={() => router.navigate('/customer/bills')} /></Box> : money && <T w={600} color="teal">All your bills are settled.</T>}
      <Button quiet label="Send us a message" onPress={() => router.navigate('/customer/care')} />
    </Screen>
  );
}

function Running() {
  const { site, reload } = useSite();
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  const { data: now, error, load } = useApi<Live>(`/sites/${site.id}/live`, 5000);
  const { data: money } = useApi<{ invoices: Invoice[] }>(`/sites/${site.id}/invoices`, 30_000);
  if (!now) return <Wait error={error} retry={load} />;
  const due = money?.invoices.filter((i) => !i.paidAt).at(-1);
  const plan = site.plan!;
  const saving = plan.billBefore - plan.billAfter - site.contract!.fee;
  const visit = site.visits.findLast((v) => v.status === 'booked');
  const title = now.fault ? 'We found a problem' : !site.plan!.systemKw ? 'Everything is running' : now.solarKw > now.useKw ? 'Your roof is running the house' : now.solarKw > 0.05 ? 'Your roof is helping out' : now.batteryKwh > 0 && now.gridKw < now.useKw / 2 ? 'Your battery is running the house' : 'The grid is running the house';
  const top = Math.max(1, ...now.today.solar);
  const x = (h: number) => (h / 24) * 350;
  const y = (v: number) => 122 - (v / top) * 100;
  const h = Math.min(23, Math.max(0, now.hour - 0.5));
  const at = now.today.solar[Math.floor(h)] + (now.today.solar[Math.min(23, Math.ceil(h))] - now.today.solar[Math.floor(h)]) * (h % 1);
  return (
    <Screen refresh={async () => { await Promise.all([reload(), load()]); }} top={
      <View style={{ backgroundColor: c.sunt, paddingTop: inset.top + 14 }}>
        <View style={{ paddingHorizontal: 20, gap: 8 }}><Row style={{ justifyContent: 'space-between' }}><T w={600} size={18}>{site.address.split(',')[0]} home</T><Logo /></Row><T head size={30} w={600}>{title}</T></View>
        <Svg accessibilityLabel={`Solar today, highest at ${top.toFixed(1)} kilowatts`} width="100%" height={130} viewBox="0 0 350 130" preserveAspectRatio="none" style={{ marginTop: 8 }}>
          <Path d={`M0 130L0 122L${now.today.solar.map((v, i) => `${x(i + 0.5)} ${y(v)}`).join('L')}L350 122L350 130z`} fill={c.sun} /><Circle cx={x(now.hour)} cy={y(at)} r="9" fill={c.card} stroke={c.ink} strokeWidth="3" />
        </Svg>
      </View>}>
      <Old />
      <Row gap={8}>{([['From roof', now.solarKw], ['Home using', now.useKw], [now.gridKw < 0 ? 'To the grid' : 'From grid', Math.abs(now.gridKw)]] as const).filter(([t]) => plan.systemKw || t !== 'From roof').map(([t, v]) => <View key={t} style={{ flex: 1 }}><T size={15} color="mute">{t}</T><T size={22} w={600}>{v.toFixed(2)} kW</T></View>)}</Row>
      <T size={15} color="mute">Simulated meter, updated every few seconds.</T>
      {now.batterySize > 0 && <View style={{ gap: 6 }}><Row style={{ justifyContent: 'space-between' }}><T w={600}>Battery</T><T w={600}>{Math.round((now.batteryKwh / now.batterySize) * 100)}%</T></Row><View style={{ height: 14, borderRadius: 7, backgroundColor: c.line, overflow: 'hidden' }}><View style={{ height: 14, backgroundColor: c.teal, width: `${(now.batteryKwh / now.batterySize) * 100}%` }} /></View></View>}
      {now.fault && <Box tone="sunt"><T w={600} size={19}>{now.fault === 'inverter_off' ? 'The inverter has stopped' : 'The panels are making less than they should'}</T><T>We spotted this, so you don’t need to report it. Your home still has power from the grid.</T><Button label="See what happens next" onPress={() => router.navigate('/customer/care')} /></Box>}
      {due && <Box tone="brand" style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><T color="on">{due.periodStart ? monthName(due.periodStart) : 'First'} bill, due {shortDate(due.dueAt)}</T><T color="on" size={30} w={600}>{inr(due.total)}</T></View><Pressable accessibilityRole="button" onPress={() => router.navigate('/customer/bills')} style={{ backgroundColor: c.on, minHeight: 48, borderRadius: 999, paddingHorizontal: 22, justifyContent: 'center' }}><T w={600} color="brand">Pay now</T></Pressable></Box>}
      <Row style={{ justifyContent: 'space-between' }}><T style={{ flex: 1 }}>{saving > 0 ? 'Less than before you joined' : `More than before${plan.batteryKwh ? ', for backup power' : site.services.some((s) => s === 'Cooling' || s === 'EV charging') ? ', for the add-ons' : ''}`}</T><T size={21} w={600} color={saving > 0 ? 'teal' : 'ink'}>{inr(Math.abs(saving))} a month</T></Row>
      <Row gap={14} style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 16 }}><Icon name="panel" size={28} color={c.ink} /><View style={{ flex: 1 }}><T w={600}>{systemName(plan, site.services)}</T><T color="mute">{now.fault ? 'Needs a visit.' : 'Working normally.'}{visit ? ` Visit on ${shortDate(visit.day)}.` : ''}</T></View></Row>
      <Button quiet label="Report a problem" onPress={() => router.navigate('/customer/care')} />
    </Screen>
  );
}

const HEAD: Record<Status, [string, string]> = {
  ESTIMATED: ['Next, show us the site', 'Two photos and we can book your visit.'], PHOTOS_SENT: ['We are booking your visit', 'We are matching an engineer to the time you picked.'], VISIT_BOOKED: ['Your visit is booked', ''], VISIT_DONE: ['We are pricing your plan', 'You get a notification when it is ready.'], PLAN_SENT: ['Your plan is ready', ''],
  ACCEPTED: ['Pay your first month', 'We book the installation as soon as it goes through.'], PAID: ['You are all set', 'We are booking your installation.'], INSTALLING: ['We are installing your system', 'Each stage shows here as it is finished.'], LIVE: ['', ''], ENDED: ['', ''], CANCELLED: ['This plan was cancelled', 'Send us a message in Care to start again.'],
};
const ORDER: Status[] = ['ESTIMATED', 'PHOTOS_SENT', 'VISIT_BOOKED', 'VISIT_DONE', 'PLAN_SENT', 'ACCEPTED', 'PAID', 'INSTALLING', 'LIVE'];

function Journey() {
  const { site, reload } = useSite();
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  const act = useAction();
  const at = ORDER.indexOf(site.status);
  const visit = site.visits.findLast((v) => v.status === 'booked');
  const install = site.visits.findLast((v) => v.kind === 'install');
  const steps: [string, Status, string][] = [['Details and photos sent', 'PHOTOS_SENT', 'We need the roof and the meter'], ['Site visit done', 'VISIT_DONE', visit?.kind === 'survey' ? longDate(visit.day) : site.visitDay >= nextDays(0, 1)[0] ? `You asked for ${longDate(site.visitDay)}` : 'We will agree a day with you'], ['Plan priced', 'PLAN_SENT', 'After the visit'], ['Plan accepted and paid', 'PAID', 'When you are happy with it'], ['Installation started', 'INSTALLING', install ? longDate(install.day) : 'Booked after the first payment'], ['Tested and switched on', 'LIVE', 'When the safety test passes']];
  const next = steps.findIndex(([, s]) => ORDER.indexOf(s) > at);
  const [title, text] = HEAD[site.status];
  return (
    <Screen refresh={reload} top={<View style={{ backgroundColor: c.tint, paddingTop: inset.top + 22, paddingBottom: 22, paddingHorizontal: 20, gap: 8 }}><T head size={32} w={600}>{title}</T><T>{visit ? `${visit.engineer} comes on ${longDate(visit.day)}. ${visit.slot}.` : text}</T></View>}>
      <Old />
      {site.status === 'ESTIMATED' && <PhotoAsk site={site} />}
      {site.status === 'ACCEPTED' && site.contract && <Button label={`Pay ${inr(site.contract.fee)}`} onPress={() => router.navigate('/customer/bills')} />}
      {site.status !== 'CANCELLED' && <View>{steps.map(([t, s, soon], i) => {
        const done = ORDER.indexOf(s) <= at;
        const colour = done ? c.teal : i === next ? c.sun : c.line;
        const when = site.history.findLast((h) => h.status === s);
        return <View key={t} accessible style={{ flexDirection: 'row', gap: 16, minHeight: 74 }}><View style={{ alignItems: 'center' }}><View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: colour, backgroundColor: done || i === next ? colour : 'transparent' }} />{i < 5 && <View style={{ width: 3, flex: 1, backgroundColor: done ? c.teal : c.line }} />}</View>
          <View style={{ flex: 1, paddingBottom: 14 }}><T size={19} w={600} color={done || i === next ? 'ink' : 'mute'}>{t}</T><T size={16} color="mute">{done && when ? shortDate(when.at) : soon}</T>{s === 'LIVE' && site.status === 'INSTALLING' && install?.steps.map((q) => <T key={q.name} size={16} w={600} color="teal">{q.name}</T>)}</View></View>;
      })}</View>}
      {visit && <View style={{ gap: 10 }}>{!visit.confirmed && <Button label="Confirm the visit" busy={act.busy} onPress={() => act.run(() => api(`/visits/${visit.id}/confirm`, 'POST')).then(reload)} />}{act.message}<Row gap={10}><Button flex={1} quiet label="Change the day" onPress={() => router.navigate('/customer/care')} /><Button flex={1} label={`Call ${visit.engineer.split(' ')[0]}`} onPress={() => Linking.openURL(`tel:+91${visit.engineerPhone}`)} /></Row></View>}
    </Screen>
  );
}

function PhotoAsk({ site }: { site: Site }) {
  const { reload } = useSite();
  const { c } = useTheme();
  const act = useAction();
  const have = new Set(site.photos.map((p) => p.kind));
  return <View style={{ gap: 10 }}>{([['roof', 'The roof', 'From one corner'], ['meter', 'The electricity meter', 'Close enough to read'], ['switchboard', 'The switchboard', 'If you can']] as const).map(([k, t, d]) => (
    <Pressable key={k} accessibilityRole="button" disabled={act.busy} onPress={() => act.run(async () => { const shot = await takePhoto(); if (shot) { await api(`/sites/${site.id}/photos`, 'POST', { kind: k, mime: 'image/jpeg', data: shot.data }); await reload(); } })} style={{ flexDirection: 'row', gap: 14, alignItems: 'center', padding: 16, borderRadius: 18, borderWidth: 2, borderStyle: have.has(k) ? 'solid' : 'dashed', borderColor: have.has(k) ? c.teal : c.mute }}><Icon name={have.has(k) ? 'check' : 'cam'} size={28} color={c.ink} /><View><T w={600}>{t}</T><T size={16} color="mute">{have.has(k) ? 'Added' : d}</T></View></Pressable>))}{act.busy && <T color="mute">Sending your photo…</T>}{act.message}</View>;
}

function Review() {
  const { site, reload } = useSite();
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  const act = useAction();
  const change = useAction();
  const plan = site.plan!;
  const [months, setMonths] = useState(plan.lockInMonths);
  const [name, setName] = useState('');
  const [pan, setPan] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const o = plan.options.find((q) => q.months === months) ?? plan.options[0];
  const line = (t: string, a: string, w: 400 | 600 = 400) => <Row key={t} style={{ justifyContent: 'space-between' }}><T w={w} style={{ flex: 1 }}>{t}</T><T w={w}>{a}</T></Row>;
  return (
    <Screen refresh={reload} top={<View style={{ backgroundColor: c.tint, paddingTop: inset.top + 22, paddingBottom: 22, paddingHorizontal: 20, gap: 4 }}><T head size={26} w={600}>Your plan is ready</T><T size={56} w={600}>{inr(o.fee)}</T><T>a month including GST, for {o.months / 12} years</T></View>}>
      {plan.message ? <T>{plan.message}</T> : null}
      <Pick label="Choose your lock-in" hint="Longer costs less each month." options={plan.options.map((q) => q.months)} value={o.months} show={(m) => `${m / 12} years`} onPick={setMonths} />
      <Box>{line(`${site.profile.discom} bill today`, inr(plan.billBefore))}{line(`${site.profile.discom} bill with this plan`, inr(plan.billAfter))}{line('Subscription', inr(o.fee))}{line('New total', inr(plan.billAfter + o.fee), 600)}<T w={600} color={o.saving > 0 ? 'teal' : 'ink'}>{o.saving > 0 ? `You keep about ${inr(o.saving)} more each month` : `You pay about ${inr(-o.saving)} more each month${plan.batteryKwh ? ', for backup power' : ''}`}</T></Box>
      <View style={{ gap: 6 }}><T head size={22} w={600}>If you leave early</T><T>{o.exitAfter24 > 0 ? `After 2 years, the fee would be ${inr(o.exitAfter24)}. It falls every month and is zero once your lock-in ends.` : 'There is no fee after 2 years.'}</T></View>
      <View style={{ gap: 6 }}><T head size={22} w={600}>Who owns what</T><T>We own the {systemName(plan, site.services)} and look after it. Solar covers your use first each month. Units left at month end are ours and don’t carry over.</T></View>
      {plan.systemKw > 0 && <View style={{ gap: 6 }}><T head size={22} w={600}>Our output promise</T><T>We promise {plan.promisedUnits.toLocaleString('en-IN')} units a year. If your roof makes less than 99% of that, we take ₹{plan.shortfallRate} off your bill for each missing unit, up to one month’s fee.</T></View>}
      <View style={{ gap: 16, borderTopWidth: 2, borderColor: c.ink, paddingTop: 18 }}><T head size={24} w={600}>Sign your agreement</T><Input label="Your full name, as a signature" value={name} onChangeText={setName} error={act.fields.signedName} /><Input label="PAN" value={pan} onChangeText={setPan} autoCapitalize="characters" autoCorrect={false} maxLength={10} error={act.fields.pan} /><T size={16} color="mute">We keep only the last four characters.</T>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed(!agreed)} style={{ flexDirection: 'row', gap: 12, minHeight: 48 }}><View style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: agreed ? c.brand : c.mute, backgroundColor: agreed ? c.brand : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{agreed && <Icon name="check" size={20} color={c.on} />}</View><T style={{ flex: 1 }}>I have read this page, including the early exit fee, and I agree to it</T></Pressable>
        {act.message}<Button label={`Accept and pay ${inr(o.fee)}`} busy={act.busy} off={!agreed} onPress={() => act.run(() => api(`/sites/${site.id}/accept`, 'POST', { planId: plan.id, lockInMonths: o.months, signedName: name, pan, agreed })).then(async (ok) => { if (ok) { await reload(); router.navigate('/customer/bills'); } })} />
        {note === null ? <Button quiet label="Ask for a change" onPress={() => setNote('')} /> : <><Input label="What would you like to change?" multiline value={note} onChangeText={setNote} error={change.fields.note} />{change.message}<Button quiet label="Send to the team" busy={change.busy} off={!note.trim()} onPress={() => change.run(() => api(`/sites/${site.id}/change`, 'POST', { note })).then(reload)} /></>}</View>
    </Screen>
  );
}
