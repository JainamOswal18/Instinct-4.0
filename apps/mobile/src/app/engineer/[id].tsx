import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { INSTALL_STEPS, panelSpace, SERVICES, SurveyRequest, type Service } from '@eaas/contract';
import { sizeSolar } from '@eaas/pricing';
import { longDate, useApi, type Job } from '@/lib/api';
import { Icon } from '@/lib/icons';
import { KIND, stateOf } from '@/lib/jobs';
import { keepFile, takePhoto } from '@/lib/photo';
import { add, useQueue } from '@/lib/queue';
import { Box, Button, Input, Pick, Row, Screen, T, useAction, useTheme, Wait } from '@/lib/ui';

export default function JobPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queue = useQueue();
  const { data, error, old, load } = useApi<{ jobs: Job[] }>('/jobs');
  useEffect(() => { load(); }, [queue.length, load]);
  const job = data?.jobs.find((j) => j.id === id);
  if (!data) return <Wait error={error} retry={load} />;
  if (!job) return <Screen><T head size={30} w={600}>This job is no longer yours</T><T color="mute">It was finished, or operations gave it to someone else.</T><Button label="Back to jobs" onPress={back} /></Screen>;
  const state = stateOf(job, queue);
  const saved = old || state.waiting;
  if (state.done) return <Screen><T head size={30} w={600}>{KIND[job.kind]} finished</T><T>{state.waiting ? 'It is saved on this phone and will send when there is signal.' : `${job.customer} and the team have been told.`}</T><Button label="Back to jobs" onPress={back} /></Screen>;
  if (job.kind === 'survey') return <Survey job={job} saved={saved} />;
  return job.kind === 'install' ? <Install job={job} done={state.steps} saved={saved} /> : <ServiceVisit job={job} saved={saved} />;
}
const back = () => (router.canGoBack() ? router.back() : router.replace('/engineer'));

function Head({ job, saved, title }: { job: Job; saved: boolean; title: string }) {
  return <><Row style={{ justifyContent: 'space-between' }}><Pressable accessibilityRole="button" onPress={back} style={{ minHeight: 44, justifyContent: 'center' }}><T w={600} color="brand">All jobs</T></Pressable>{saved && <Box tone="sunt" style={{ paddingVertical: 3, paddingHorizontal: 12, borderRadius: 99 }}><T size={15} w={600}>Saved offline</T></Box>}</Row><T w={600}>{job.customer}, {job.address.split(',')[0]}</T><T head size={30} w={600}>{title}</T></>;
}

function Contact({ job }: { job: Job }) {
  return <><T>{job.address}, {job.pin}. {longDate(job.day)}. {job.slot}. Speaks {job.language}.</T><Row gap={10}><Button flex={1} quiet label="Call" onPress={() => Linking.openURL(`tel:+91${job.phone}`)} /><Button flex={1} quiet label="Directions" onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${job.address} ${job.pin}`)}`)} /></Row></>;
}

/** Photos go into the queue straight away, so closing the app never loses one. */
function Photos({ job, kind, label }: { job: Job; kind: string; label: string }) {
  const { c } = useTheme();
  const act = useAction();
  const [n, setN] = useState(0);
  return <View style={{ gap: 6 }}><Pressable accessibilityRole="button" disabled={act.busy} onPress={() => act.run(async () => { const shot = await takePhoto(); if (!shot) return; const { file, data } = await keepFile(shot.data); await add({ visitId: job.id, label: `Photo for ${job.customer}`, method: 'POST', path: `/sites/${job.siteId}/photos`, file, body: { kind, mime: 'image/jpeg', ...(data ? { data } : {}) } }); setN((x) => x + 1); })} style={{ minHeight: 84, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: c.mute, flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'center' }}><Icon name="cam" size={28} color={c.ink} /><T w={600}>{act.busy ? 'Saving…' : n ? `${n} added. Add another` : label}</T></Pressable>{act.message}</View>;
}

interface Answers { roofLengthM: string; roofWidthM: string; roofType: string | null; shade: string | null; wiring: string | null; earthing: boolean | null; meterReading: string; agreedServices: Service[]; batteryKwh: 0 | 5 | 10; notes: string }
const STEPS = ['Before you start', 'Roof and space', 'Wiring and meter', 'What they want', 'Check and send'];
const NEXT = ['roof', 'wiring', 'services', 'check'];
const FIELD_STEP: Record<string, number> = { roofLengthM: 1, roofWidthM: 1, roofType: 1, shade: 1, wiring: 2, earthing: 2, meterReading: 2, agreedServices: 3, batteryKwh: 3, notes: 3 };

function Survey({ job, saved }: { job: Job; saved: boolean }) {
  const { c } = useTheme();
  const key = `draft:${job.id}`;
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [a, setA] = useState<Answers | null>(null);
  useEffect(() => { AsyncStorage.getItem(key).then((s) => { const d = s ? JSON.parse(s) : null; setA(d?.a ?? { roofLengthM: '', roofWidthM: '', roofType: null, shade: null, wiring: null, earthing: null, meterReading: '', agreedServices: job.services, batteryKwh: job.batteryKwh, notes: '' }); setStep(d?.step ?? 0); }); }, [key]);
  useEffect(() => { if (a) AsyncStorage.setItem(key, JSON.stringify({ a, step })); }, [a, step, key]);
  if (!a) return <Wait />;
  const set = (change: Partial<Answers>) => { setA({ ...a, ...change }); setErrors({}); };
  // "18,420" and "1,18,420" group thousands. A single comma before one or two digits is a decimal point.
  const num = (s: string) => { const t = s.trim(); return t === '' ? undefined : Number(/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.')); };
  const body = { ...a, roofLengthM: num(a.roofLengthM), roofWidthM: num(a.roofWidthM), meterReading: num(a.meterReading), batteryKwh: a.agreedServices.includes('Battery') ? a.batteryKwh || 5 : 0 };
  const check = (upTo: number) => {
    const res = SurveyRequest.safeParse(body);
    const bad: Record<string, string> = {};
    if (!res.success) for (const i of res.error.issues) { const f = String(i.path[0]); if (FIELD_STEP[f] <= upTo) bad[f] ??= i.message.startsWith('Invalid') || i.message.startsWith('Too') ? 'Check this answer' : i.message; }
    setErrors(bad);
    const first = Object.keys(bad).map((f) => FIELD_STEP[f]).sort()[0];
    if (first !== undefined) setStep(first);
    return first === undefined;
  };
  const send = async () => {
    if (!check(4)) return;
    await add({ visitId: job.id, label: `Site visit for ${job.customer}`, method: 'PUT', path: `/visits/${job.id}/survey`, body });
    await AsyncStorage.removeItem(key);
  };
  const L = body.roofLengthM, W = body.roofWidthM;
  const space = L && W && a.shade ? panelSpace({ roofLengthM: L, roofWidthM: W, shade: a.shade as 'None' }) : null;
  const kw = sizeSolar(job.monthlyUnits, Math.min(job.profile.sanctionedLoadKw, 10));
  const err = (f: string) => errors[f] && <T size={16} color="bad">{errors[f]}</T>;
  const p = job.profile;
  return (
    <Screen footer={<>{step > 0 && <Button quiet flex={1} label="Back" onPress={() => setStep(step - 1)} />}<Button flex={2} label={step === 4 ? 'Send to operations' : `Next: ${NEXT[step]}`} onPress={() => (step === 4 ? send() : check(step) && setStep(step + 1))} /></>}>
      <Head job={job} saved={saved} title={STEPS[step]} />
      <View accessibilityLabel={`Step ${step + 1} of 5`} accessible style={{ flexDirection: 'row', gap: 5 }}>{STEPS.map((s, i) => <View key={s} style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: i <= step ? c.brand : c.line }} />)}</View>
      {step === 0 && <><Contact job={job} /><Box><T w={600}>What they told us</T><T>Uses {job.monthlyUnits} units a month. {p.homeType}, roof used by: {p.roofAccess.toLowerCase()}.</T><T>{p.sanctionedLoadKw} kW, {p.phase.toLowerCase()}. ACs: {p.acs}. Power cuts: {p.powerCuts.toLowerCase()}.</T><T>Cares most about: {p.goal.toLowerCase()}.</T></Box><T>Check who owns the roof, and ask before going up. Do not open a live switchboard.</T></>}
      {step === 1 && <><Photos job={job} kind="roof" label="Add a roof photo" /><Row style={{ alignItems: 'flex-start' }}><Input label="Length, in metres" keyboardType="decimal-pad" value={a.roofLengthM} onChangeText={(t) => set({ roofLengthM: t })} error={errors.roofLengthM} /><Input label="Width, in metres" keyboardType="decimal-pad" value={a.roofWidthM} onChangeText={(t) => set({ roofWidthM: t })} error={errors.roofWidthM} /></Row><Pick label="Roof type" options={['Concrete', 'Metal', 'Tiled']} value={a.roofType} onPick={(roofType) => set({ roofType })} />{err('roofType')}<Pick label="Shade between 9 am and 4 pm" options={['None', 'Some', 'A lot']} value={a.shade} onPick={(shade) => set({ shade })} />{err('shade')}
        {space !== null && <Box tone={space >= kw * 2 ? 'tealt' : 'sunt'}><T>Space for <T w={600}>{space} panels</T>. This home needs {kw * 2}, which is {kw} kW.</T></Box>}</>}
      {step === 2 && <><Photos job={job} kind="switchboard" label="Add a switchboard photo" /><Pick label="Wiring" options={['Good', 'Needs work', 'Unsafe']} value={a.wiring} onPick={(wiring) => set({ wiring })} />{err('wiring')}<Pick label="Earthing" options={[true, false]} value={a.earthing} show={(v) => (v ? 'Present' : 'Missing')} onPick={(earthing) => set({ earthing })} />{err('earthing')}<Input label="Meter reading, in units" keyboardType="decimal-pad" value={a.meterReading} onChangeText={(t) => set({ meterReading: t })} error={errors.meterReading} />{a.wiring === 'Unsafe' && <Box tone="badt"><T w={600} color="bad">Tell the customer now, and do not leave it switched on.</T></Box>}</>}
      {step === 3 && <><Pick label="Services they agreed to" options={SERVICES} value={a.agreedServices} onPick={(s) => set({ agreedServices: a.agreedServices.includes(s) ? a.agreedServices.filter((x) => x !== s) : [...a.agreedServices, s] })} />{err('agreedServices')}{a.agreedServices.includes('Battery') && <Pick label="Battery size" hint="5 kWh runs lights, fans and a fridge." options={[5, 10] as const} value={a.batteryKwh || 5} show={(k) => `${k} kWh`} onPick={(batteryKwh) => set({ batteryKwh })} />}<Input label="What did you discuss?" multiline value={a.notes} onChangeText={(notes) => set({ notes })} error={errors.notes} /></>}
      {step === 4 && <View>{([['Roof', `${a.roofLengthM} × ${a.roofWidthM} m, ${a.roofType?.toLowerCase()}`], ['Space', `${space} panels`], ['Wiring', a.wiring ?? ''], ['Earthing', a.earthing ? 'Present' : 'Missing'], ['Meter', `${a.meterReading} units`], ['Services', a.agreedServices.join(', ')], ['Notes', a.notes]] as const).map(([k, v]) => <View key={k} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line }}><T size={16} color="mute">{k}</T><T>{v}</T></View>)}<T style={{ marginTop: 14 }}>Once sent, only operations can change it.</T></View>}
    </Screen>
  );
}

function Install({ job, done, saved }: { job: Job; done: number; saved: boolean }) {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const last = done === INSTALL_STEPS.length - 1;
  const finish = async () => { setBusy(true); await add({ visitId: job.id, label: INSTALL_STEPS[done], method: 'POST', path: `/visits/${job.id}/steps/${done}` }); setBusy(false); };
  return (
    <Screen footer={<Button flex={1} label={last ? 'Safety test passed, switch on' : `Finished: ${INSTALL_STEPS[done].toLowerCase()}`} busy={busy} onPress={finish} />}>
      <Head job={job} saved={saved} title={INSTALL_STEPS[done]} /><Contact job={job} />
      <View>{INSTALL_STEPS.map((s, i) => <Row key={s} gap={14} style={{ minHeight: 56, borderBottomWidth: 1, borderColor: c.line }}><View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: i < done ? c.teal : i === done ? c.sun : c.line, backgroundColor: i < done ? c.teal : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{i < done && <Icon name="check" size={18} color={c.bg} />}</View><T size={18} w={i === done ? 600 : 400} color={i > done ? 'mute' : 'ink'}>{s}</T></Row>)}</View>
      <Photos job={job} kind="install" label="Add a photo of this stage" />
      {last && <Box tone="sunt"><T w={600}>Only press this after the test passes.</T><T>It switches the home on and starts the customer’s plan.</T></Box>}
    </Screen>
  );
}

function ServiceVisit({ job, saved }: { job: Job; saved: boolean }) {
  const [note, setNote] = useState('');
  return (
    <Screen footer={<Button flex={1} label="Finish the visit" off={!note.trim()} onPress={() => add({ visitId: job.id, label: `Service visit for ${job.customer}`, method: 'POST', path: `/visits/${job.id}/finish`, body: { note } })} />}>
      <Head job={job} saved={saved} title="Service visit" /><Contact job={job} /><Photos job={job} kind="problem" label="Add a photo" /><Input label="What did you do?" multiline value={note} onChangeText={setNote} /><T color="mute">The customer sees this note, and open problems are marked as fixed.</T>
    </Screen>
  );
}
