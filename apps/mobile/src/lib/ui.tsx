import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ApiFail } from './api';

const LIGHT = { bg: '#fff', soft: '#F3F5F2', card: '#fff', ink: '#10203A', mute: '#55627A', line: '#DCE1E5', brand: '#1746D1', on: '#fff', tint: '#E8EEFF', sun: '#F2A100', sunt: '#FFF1CC', teal: '#0A7468', tealt: '#DCF2EE', bad: '#A92D1B', badt: '#FCE7E2' };
const DARK: typeof LIGHT = { bg: '#0E1626', soft: '#141F33', card: '#18243B', ink: '#EDF2FA', mute: '#A9B5CA', line: '#2C3A55', brand: '#86A4FF', on: '#0B1530', tint: '#1F2E57', sun: '#FFBE3D', sunt: '#3B2E12', teal: '#5AD6C6', tealt: '#143B39', bad: '#FF9C8A', badt: '#43221E' };
export type Colour = keyof typeof LIGHT;

const Theme = createContext({ c: LIGHT, dark: false, flip: () => {} });
export const useTheme = () => useContext(Theme);
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false);
  useEffect(() => { AsyncStorage.getItem('theme').then((t) => setDark(t === 'dark')); }, []);
  return <Theme.Provider value={{ c: dark ? DARK : LIGHT, dark, flip: () => { setDark(!dark); AsyncStorage.setItem('theme', dark ? 'light' : 'dark'); } }}>{children}</Theme.Provider>;
}

const FONT = { 400: 'AnekLatin_400Regular', 500: 'AnekLatin_500Medium', 600: 'AnekLatin_600SemiBold' };
export function T({ size = 17, w = 400, color = 'ink', style, children, head, lines }: { size?: number; w?: 400 | 500 | 600; color?: Colour; style?: StyleProp<TextStyle>; children: ReactNode; head?: boolean; lines?: number }) {
  const { c } = useTheme();
  return <Text accessibilityRole={head ? 'header' : undefined} numberOfLines={lines} style={[{ fontFamily: FONT[w], fontSize: size, lineHeight: size * (size > 24 ? 1.15 : 1.42), color: c[color] }, style]}>{children}</Text>;
}

export function Screen({ children, top, footer, refresh }: { children: ReactNode; top?: ReactNode; footer?: ReactNode; refresh?: () => Promise<void> }) {
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingBottom: 32 }} refreshControl={refresh ? <RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await refresh(); setBusy(false); }} /> : undefined}>
        {top ?? <View style={{ height: inset.top + 14 }} />}
        <View style={{ paddingHorizontal: 20, paddingTop: top ? 18 : 6, gap: 18, width: '100%', maxWidth: 640, alignSelf: 'center' }}>{children}</View>
      </ScrollView>
      {footer && <View style={{ flexDirection: 'row', gap: 10, padding: 14, paddingHorizontal: 20, paddingBottom: Math.max(inset.bottom, 14), borderTopWidth: 1, borderColor: c.line }}>{footer}</View>}
    </View>
  );
}

export function Button({ label, onPress, quiet, busy, off, flex }: { label: string; onPress: () => void; quiet?: boolean; busy?: boolean; off?: boolean; flex?: number }) {
  const { c } = useTheme();
  const dead = busy || off;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: dead, busy }} disabled={dead} onPress={onPress} style={({ pressed }) => ({ minHeight: 50, borderRadius: 999, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center', flex, backgroundColor: quiet ? 'transparent' : c.brand, borderWidth: quiet ? 1.5 : 0, borderColor: c.mute, opacity: dead ? 0.5 : pressed ? 0.8 : 1 })}>
      {busy ? <ActivityIndicator color={quiet ? c.ink : c.on} /> : <T w={600} color={quiet ? 'ink' : 'on'} style={{ textAlign: 'center' }}>{label}</T>}
    </Pressable>
  );
}

export function Box({ tone = 'soft', children, style }: { tone?: Colour; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c[tone], borderRadius: 22, padding: 18, gap: 8 }, style]}>{children}</View>;
}
export const Row = ({ children, gap = 12, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;

export function Pick<V extends string | number | boolean>({ label, hint, options, value, onPick, show = String }: { label: string; hint?: string; options: readonly V[]; value: V | readonly V[] | null; onPick: (v: V) => void; show?: (v: V) => string }) {
  const { c } = useTheme();
  const many = Array.isArray(value);
  return (
    <View style={{ gap: 8 }}><T w={600}>{label}</T>{hint && <T size={16} color="mute">{hint}</T>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{options.map((o) => { const on = many ? (value as readonly V[]).includes(o) : value === o; return (
        <Pressable key={String(o)} accessibilityRole={many ? 'checkbox' : 'radio'} accessibilityState={many ? { checked: on } : { selected: on }} onPress={() => onPick(o)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 14, borderWidth: 2, borderColor: on ? c.brand : c.line, backgroundColor: on ? c.tint : 'transparent' }}><T w={500}>{show(o)}</T></Pressable>); })}</View>
    </View>
  );
}

export function Input({ label, error, ...props }: { label: string; error?: string } & TextInputProps) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 5, flex: props.multiline ? undefined : 1 }}><T w={600}>{label}</T>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.mute} {...props} style={{ minHeight: props.multiline ? 104 : 50, textAlignVertical: props.multiline ? 'top' : 'center', borderWidth: error ? 2 : 1.5, borderColor: error ? c.bad : c.mute, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontFamily: FONT[400], fontSize: 17, color: c.ink, backgroundColor: c.card }} />
      {error && <T size={16} color="bad">{error}</T>}
    </View>
  );
}

export const Wait = ({ error, retry }: { error?: ApiFail | null; retry?: () => void }) => <Screen>{error ? <><T color="bad" w={600}>{error.message}</T>{retry && <Button label="Try again" onPress={retry} />}</> : <T color="mute">Loading…</T>}</Screen>;

/** Runs one action at a time and keeps its error next to the button. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiFail | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true); setError(null);
    try { await work(); return true; } catch (e) { setError(e as ApiFail); return false; } finally { setBusy(false); }
  };
  return { busy, run, fields: error?.fields ?? {}, message: error ? <T color="bad" w={600}>{error.message}</T> : null };
}
