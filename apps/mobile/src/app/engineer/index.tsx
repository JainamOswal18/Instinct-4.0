import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { api, longDate, nextDays, signOut, useApi, type Job, type Me } from '@/lib/api';
import { Logo } from '@/lib/icons';
import { KIND, stateOf } from '@/lib/jobs';
import { drop, useQueue } from '@/lib/queue';
import { Box, Button, Row, Screen, T, useTheme } from '@/lib/ui';

export default function Jobs() {
  const { c, dark, flip } = useTheme();
  const queue = useQueue();
  const { data, error, old, load } = useApi<{ jobs: Job[] }>('/jobs', 30_000);
  useEffect(() => { load(); }, [queue.length, load]);
  const { data: me, load: loadMe } = useApi<Me>('/me', 30_000);
  const news = me?.notifications.filter((n) => !n.read && n.link === '/jobs').slice(0, 4) ?? [];
  const today = nextDays(0, 1)[0];
  const jobs = data?.jobs.map((j) => ({ ...j, ...stateOf(j, queue) })) ?? [];
  const open = jobs.filter((j) => !j.done);
  const groups = [['Today and earlier', open.filter((j) => j.day <= today)], ['Coming up', open.filter((j) => j.day > today)], ['Finished this week', jobs.filter((j) => j.done)]] as const;
  const stuck = queue.filter((t) => t.problem);
  return (
    <Screen refresh={load}>
      <Row style={{ justifyContent: 'space-between' }}><Logo /><Row gap={8}><Button quiet label={dark ? 'Light' : 'Dark'} onPress={flip} /><Button quiet label="Sign out" onPress={() => signOut().then(() => router.replace('/sign-in'))} /></Row></Row>
      <T head size={32} w={600}>{open.length ? `${open.length} job${open.length > 1 ? 's' : ''} to do` : 'No jobs waiting'}</T>
      {(old || queue.length > 0) && <Box tone="sunt"><T w={600}>{old ? 'Working offline' : 'Sending your work'}</T><T>{queue.length ? `${queue.length} item${queue.length > 1 ? 's are' : ' is'} saved on this phone and will send when there is signal.` : 'You can carry on. Everything is saved on this phone.'}</T></Box>}
      {stuck.map((t) => <Box key={t.key} tone="badt"><T w={600} color="bad">{t.label} was not accepted</T><T>{t.problem}</T><Button quiet label="Remove it from this phone" onPress={() => drop(t)} /></Box>)}
      {news.length > 0 && <Box tone="tint" style={{ gap: 10 }}><T head size={20} w={600}>What changed</T>{news.map((n) => <View key={n.id}><T w={600}>{n.title}</T><T>{n.body}</T></View>)}<Button quiet label="Got it" onPress={() => api('/me/read', 'POST').then(loadMe).catch(() => {})} /></Box>}
      {!data && <T color={error ? 'bad' : 'mute'}>{error?.message ?? 'Loading…'}</T>}
      {groups.map(([title, list]) => list.length > 0 && <View key={title}><T head size={22} w={600}>{title}</T>{list.map((j) => (
        <Pressable key={j.id} accessibilityRole="button" onPress={() => router.push(`/engineer/${j.id}`)} style={{ paddingVertical: 14, borderBottomWidth: 1, borderColor: c.line, gap: 2 }}><Row style={{ justifyContent: 'space-between' }}><T size={19} w={600}>{j.customer}</T><T w={600} color={j.waiting ? 'mute' : j.done ? 'teal' : 'brand'}>{j.waiting ? 'Saved on phone' : j.done ? 'Done' : KIND[j.kind]}</T></Row><T>{j.address}</T><T size={16} color="mute">{longDate(j.day)}. {j.slot}.{j.confirmed || j.done ? '' : ' Not confirmed yet.'}</T></Pressable>))}</View>)}
    </Screen>
  );
}
