import { Tabs } from 'expo-router';
import { useCallback } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApi, type Me, type Site } from '@/lib/api';
import { Icon, type IconName } from '@/lib/icons';
import { SiteContext } from '@/lib/site';
import { useTheme, Wait } from '@/lib/ui';

const TABS: [string, string, IconName][] = [['index', 'Home', 'home'], ['energy', 'Energy', 'bolt'], ['bills', 'Bills', 'bill'], ['care', 'Care', 'tool'], ['account', 'Account', 'user']];

export default function CustomerLayout() {
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  const me = useApi<Me>('/me', 30_000);
  const list = useApi<{ sites: { id: string }[] }>('/sites');
  const id = list.data?.sites[0]?.id;
  const site = useApi<Site>(id ? `/sites/${id}` : null, 10_000);
  const { load: loadMe } = me;
  const { load: loadSite } = site;
  const reload = useCallback(async () => { await Promise.all([loadMe(), loadSite()]); }, [loadMe, loadSite]);
  const error = me.error ?? list.error ?? site.error;
  if (!me.data || !site.data) return <Wait error={error} retry={() => { list.load(); reload(); }} />;
  return (
    <SiteContext value={{ site: site.data, me: me.data, old: site.old, error, reload }}>
      <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.brand, tabBarInactiveTintColor: c.mute, tabBarLabelStyle: { fontFamily: 'AnekLatin_600SemiBold', fontSize: 14 }, tabBarStyle: { height: 66 + inset.bottom, paddingTop: 6, backgroundColor: c.card, borderTopColor: c.line } }}>
        {TABS.map(([name, title, icon]) => <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color }) => <Icon name={icon} color={String(color)} /> }} />)}
      </Tabs>
    </SiteContext>
  );
}
