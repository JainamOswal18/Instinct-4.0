import { Stack } from 'expo-router';
import { useMemo } from 'react';
import { useApi, type Me } from '@/lib/api';
import { setOwner } from '@/lib/queue';
import { useTheme, Wait } from '@/lib/ui';

export default function EngineerLayout() {
  const { c } = useTheme();
  const { data, error, load } = useApi<Me>('/me');
  const id = data?.user.id;
  // Set before any screen below reads the queue.
  useMemo(() => { if (id) setOwner(id); }, [id]);
  return id ? <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} /> : <Wait error={error} retry={load} />;
}
