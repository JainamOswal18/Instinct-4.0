import { Redirect, router } from 'expo-router';
import { session, signOut, useApi, type Me } from '@/lib/api';
import { Button, Screen, T, Wait } from '@/lib/ui';

/** Sends each person to their own side of the app. */
export default function Start() {
  const signedIn = session.has();
  const { data, error, load } = useApi<Me>(signedIn ? '/me' : null);
  if (!signedIn) return <Redirect href="/sign-in" />;
  if (!data) return <Wait error={error} retry={load} />;
  if (data.user.role === 'CUSTOMER') return <Redirect href="/customer" />;
  if (data.user.role === 'ENGINEER') return <Redirect href="/engineer" />;
  return <Screen><T head size={30} w={600}>Use the website for operations</T><T color="mute">Pricing and booking need a bigger screen.</T><Button label="Sign out" onPress={() => signOut().then(() => router.replace('/sign-in'))} /></Screen>;
}
