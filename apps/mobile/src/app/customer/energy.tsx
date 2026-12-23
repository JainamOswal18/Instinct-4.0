import { useState } from 'react';
import { View } from 'react-native';
import { useApi, type Energy as Data } from '@/lib/api';
import { isRunning, useSite } from '@/lib/site';
import { Pick, Row, Screen, T, useTheme } from '@/lib/ui';

const PERIODS = ['day', 'week', 'month'] as const;
const WORDS = { day: 'today', week: 'this week', month: 'in these months' };

export default function Energy() {
  const { site } = useSite();
  const { c } = useTheme();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('week');
  const on = isRunning(site);
  const { data, error, load } = useApi<Data>(on ? `/sites/${site.id}/energy?period=${period}` : null, 60_000);
  if (!on) return <Screen><T head size={32} w={600}>Your energy</T><T color="mute">{site.status === 'ENDED' ? 'Your plan has ended, so there are no new readings.' : 'Your readings start when your system is switched on.'}</T></Screen>;
  const top = data ? Math.max(1, ...data.bars.flatMap((b) => [b.made, b.used])) : 1;
  return (
    <Screen refresh={load}>
      <T head size={32} w={600}>Your energy</T>
      <Pick label="Show" options={PERIODS} value={period} show={(p) => ({ day: 'Day', week: 'Week', month: 'Month' })[p]} onPick={setPeriod} />
      {!data ? <T color={error ? 'bad' : 'mute'}>{error?.message ?? 'Loading…'}</T> : <>
        <T size={21} w={600}>Your roof made {data.total.made} units {WORDS[period]}. Your home used {data.total.used}.</T>
        <Row gap={18}><Row gap={8}><View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: c.sun }} /><T size={16}>Made</T></Row><Row gap={8}><View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: c.brand }} /><T size={16}>Used</T></Row></Row>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-end' }}>{data.bars.map((b, i) => <View key={i} accessible accessibilityLabel={`${b.label}: made ${b.made}, used ${b.used} units`} style={{ flex: 1, alignItems: 'center', gap: 6 }}><View style={{ flexDirection: 'row', gap: 2, alignItems: 'flex-end', height: 180, width: '100%', borderBottomWidth: 1.5, borderColor: c.mute }}><View style={{ flex: 1, height: (b.made / top) * 178, backgroundColor: c.sun, borderTopLeftRadius: 5, borderTopRightRadius: 5 }} /><View style={{ flex: 1, height: (b.used / top) * 178, backgroundColor: c.brand, borderTopLeftRadius: 5, borderTopRightRadius: 5 }} /></View><T size={14} color="mute" lines={1}>{b.label}</T></View>)}</View>
        <View style={{ gap: 8 }}><T head size={22} w={600}>Where {data.month.name}’s power came from</T><Row style={{ justifyContent: 'space-between' }}><T>Your roof, after grid credit</T><T w={600}>{data.month.covered} units</T></Row><Row style={{ justifyContent: 'space-between' }}><T>The grid</T><T w={600}>{data.month.fromGrid} units</T></Row><T size={16} color="mute">Extra daytime units go to the grid and are set against what you use at night.</T></View>
        {data.month.health !== null && <View style={{ gap: 4 }}><T head size={22} w={600}>Is it working as it should?</T><T size={34} w={600}>{data.month.health}%</T><T>{data.month.health >= 95 ? 'Your roof is making what we expect in this month’s weather.' : 'Your roof is making less than we expect. We are looking into it.'}</T></View>}
        <T size={15} color="mute">Simulated meter.</T></>}
    </Screen>
  );
}
