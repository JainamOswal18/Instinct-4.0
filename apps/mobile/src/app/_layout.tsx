import { AnekLatin_400Regular, AnekLatin_500Medium, AnekLatin_600SemiBold, useFonts } from '@expo-google-fonts/anek-latin';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { session, whenSignedOut } from '@/lib/api';
import { ThemeProvider, useTheme } from '@/lib/ui';

export default function Root() {
  const [fonts, fontError] = useFonts({ AnekLatin_400Regular, AnekLatin_500Medium, AnekLatin_600SemiBold });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    whenSignedOut(() => router.replace('/sign-in'));
    session.load().finally(() => setReady(true));
  }, []);
  if (!ready || !(fonts || fontError)) return null;
  return <SafeAreaProvider><ThemeProvider><Pages /></ThemeProvider></SafeAreaProvider>;
}

function Pages() {
  const { c, dark } = useTheme();
  return <><StatusBar style={dark ? 'light' : 'dark'} /><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} /></>;
}
