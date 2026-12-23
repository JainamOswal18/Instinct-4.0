import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { SLOTS } from '@eaas/contract';
import { api, longDate, nextDays, useApi, type Ticket, type Visit } from '@/lib/api';
import { useSite } from '@/lib/site';
import { Box, Button, Input, Pick, Row, Screen, T, useAction, useTheme } from '@/lib/ui';

const KINDS = { Problem: 'Something is wrong', Change: 'Change my plan', Moving: 'I am moving home', 'Call back': 'Call me back' } as const;
const WAYS = ['Pass the plan to the new owner', 'Take the system with me', 'End the plan'] as const;
const ASK: Partial<Record<Kind, string>> = { Moving: 'Moving day, and the new address or new owner' };
type Kind = keyof typeof KINDS;

export default function Care() {
  const { site, reload } = useSite();
  const act = useAction();
  const { data, load } = useApi<{ tickets: Ticket[] }>('/tickets', 15_000);
  const [kind, setKind] = useState<Kind>('Problem');
  const [body, setBody] = useState('');
  const [sent, setSent] = useState(false);
  const [way, setWay] = useState<(typeof WAYS)[number]>(WAYS[0]);
  const { about, at } = useLocalSearchParams<{ about?: string; at?: string }>();
  useEffect(() => { if (about === 'Moving') setKind('Moving'); }, [about, at]);
  const visit = site.visits.findLast((v) => v.status === 'booked');
  const signed = Boolean(site.contract) && site.status !== 'ENDED' && site.status !== 'CANCELLED';
  const asked = kind === 'Moving' && data?.tickets.some((t) => t.title.startsWith('Moving home') && t.status !== 'Fixed');
  return (
    <Screen refresh={async () => { await Promise.all([load(), reload()]); }}>
      <T head size={32} w={600}>Care and help</T>
      {visit && <VisitCard key={visit.id} visit={visit} />}
      <View style={{ gap: 14 }}><T head size={22} w={600}>Send us a message</T><Pick label="What is it about?" options={Object.keys(KINDS) as Kind[]} value={kind} show={(k) => KINDS[k]} onPick={setKind} />{asked ? <T>{sent ? 'Sent. ' : ''}We have your moving request. Reply to it below if anything changes.</T> : <>{kind === 'Moving' && signed && <Pick label="What should happen to the system?" options={WAYS} value={way} onPick={setWay} />}<Input label={ASK[kind] ?? 'Tell us more'} multiline value={body} onChangeText={(t) => { setBody(t); setSent(false); }} error={act.fields.body} />{act.message}{sent && <T w={600} color="teal">Sent. Our reply will show below.</T>}<Button label="Send" busy={act.busy} off={!body.trim()} onPress={() => act.run(() => api('/tickets', 'POST', kind === 'Moving' ? { siteId: site.id, kind: 'Change', title: `Moving home: ${signed ? way.toLowerCase() : 'new address'}`, body } : { siteId: site.id, kind, title: KINDS[kind], body })).then((ok) => { if (ok) { setBody(''); setSent(true); load(); } })} /></>}</View>
      {data?.tickets.map((t) => <Request key={t.id} ticket={t} reload={load} />)}
      <Box tone="badt"><T w={600} color="bad">Smoke, sparks or a shock?</T><T>Move away and switch off your main supply if it is safe. Then call 112.</T><Button quiet label="Call 112" onPress={() => Linking.openURL('tel:112')} /></Box>
    </Screen>
  );
}

function VisitCard({ visit }: { visit: Visit }) {
  const { reload } = useSite();
  const act = useAction();
  const [moving, setMoving] = useState(false);
  const [day, setDay] = useState('');
  const [slot, setSlot] = useState<string>(SLOTS[0]);
  const send = (work: () => Promise<unknown>) => act.run(work).then((ok) => { if (ok) { setMoving(false); reload(); } });
  return (
    <Box tone="tint" style={{ gap: 12 }}><View><T size={21} w={600}>{longDate(visit.day)}</T><T>{visit.slot}, by {visit.engineer}. {visit.confirmed ? 'You confirmed this.' : ''}</T></View>
      {moving ? <><Pick label="New day" options={nextDays(1, 8)} value={day} show={(d) => longDate(d).replace(/^(\w{3})\w* (\d+) (\w{3})\w*$/, '$1 $2 $3')} onPick={setDay} /><Pick label="Time" options={SLOTS} value={slot} onPick={setSlot} />{act.message}<Button label="Save the new time" busy={act.busy} off={!day} onPress={() => send(() => api(`/visits/${visit.id}/reschedule`, 'POST', { day, slot }))} /></>
        : <>{act.message}<Row gap={10}>{!visit.confirmed && <Button flex={1} label="Confirm" busy={act.busy} onPress={() => send(() => api(`/visits/${visit.id}/confirm`, 'POST'))} />}<Button flex={1} quiet label="Change" onPress={() => setMoving(true)} /></Row></>}
    </Box>
  );
}

function Request({ ticket, reload }: { ticket: Ticket; reload: () => Promise<void> }) {
  const { me } = useSite();
  const { c } = useTheme();
  const act = useAction();
  const [text, setText] = useState('');
  return (
    <View style={{ gap: 10, borderTopWidth: 1, borderColor: c.line, paddingTop: 16 }}>
      <Row style={{ justifyContent: 'space-between' }}><T size={19} w={600} style={{ flex: 1 }}>{ticket.title}</T><T w={600} color={ticket.status === 'Fixed' ? 'teal' : 'mute'}>{ticket.status}</T></Row>
      {ticket.messages.map((m) => <View key={m.id}><T size={15} color="mute">{m.from === me.user.name ? 'You' : m.from}</T><T>{m.body}</T></View>)}
      {ticket.status !== 'Fixed' && <><Input label="Reply" value={text} onChangeText={setText} />{act.message}<Button quiet label="Send reply" busy={act.busy} off={!text.trim()} onPress={() => act.run(() => api(`/tickets/${ticket.id}/messages`, 'POST', { body: text })).then((ok) => { if (ok) { setText(''); reload(); } })} /></>}
    </View>
  );
}
