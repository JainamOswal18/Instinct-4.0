import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, longDate, shortDate, signOut } from '@/lib/api';
import { useSite } from '@/lib/site';
import { Button, Input, Row, Screen, T, useAction, useTheme } from '@/lib/ui';

/** Notifications carry website addresses. These are the same places in the app. */
const WHERE: Record<string, '/customer/bills' | '/customer/care'> = { '/app/bills': '/customer/bills', '/app/care': '/customer/care' };

export default function Account() {
  const { me, site, reload } = useSite();
  const { c, dark, flip } = useTheme();
  const act = useAction();
  const [phone, setPhone] = useState<string | null>(null);
  const line = (k: string, v: string) => <Row key={k} style={{ justifyContent: 'space-between', borderBottomWidth: 1, borderColor: c.line, paddingVertical: 11 }}><T color="mute">{k}</T><T w={500} style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T></Row>;
  return (
    <Screen refresh={reload}>
      <T head size={32} w={600}>{me.user.name}</T>
      <View>{line('Email', me.user.email)}{line('Mobile', me.user.phone ?? '')}{line('Home', site.address)}{line('Consumer number', site.profile.consumerNumber)}{site.contract && line('Plan', `${site.contract.months / 12} years`)}</View>
      {phone === null ? <Button quiet label="Change my number" onPress={() => setPhone(me.user.phone ?? '')} /> : <><Input label="Mobile number" keyboardType="phone-pad" value={phone} onChangeText={setPhone} error={act.fields.phone} />{act.message}<Button label="Save my number" busy={act.busy} onPress={() => act.run(() => api('/me', 'PATCH', { phone })).then((ok) => { if (ok) { setPhone(null); reload(); } })} /></>}
      <View style={{ gap: 4 }}><T head size={22} w={600}>Notifications</T>{me.notifications.length === 0 && <T color="mute">Nothing yet.</T>}{me.notifications.slice(0, 8).map((n) => <Pressable key={n.id} accessibilityRole="button" onPress={() => router.navigate(WHERE[n.link ?? ''] ?? '/customer')} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line }}><T w={600}>{n.title}</T><T>{n.body}</T><T size={15} color="mute">{shortDate(n.at)}</T></Pressable>)}</View>
      {site.liveAt && <T color="mute">Switched on {longDate(site.liveAt)}.</T>}
      <Button quiet label="Moving home" onPress={() => router.navigate({ pathname: '/customer/care', params: { about: 'Moving', at: String(Date.now()) } })} />
      <Button quiet label={dark ? 'Use light colours' : 'Use dark colours'} onPress={flip} />
      <Button quiet label="Sign out" onPress={() => signOut().then(() => router.replace('/sign-in'))} />
    </Screen>
  );
}
