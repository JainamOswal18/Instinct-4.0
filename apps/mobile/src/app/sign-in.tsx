import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { api, session, WEB } from '@/lib/api';
import { Logo } from '@/lib/icons';
import { Button, Input, Row, Screen, T, useAction } from '@/lib/ui';

export default function SignIn() {
  const act = useAction();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const go = () => act.run(async () => {
    const { token } = await api<{ token: string }>('/login', 'POST', { email, password });
    await session.save(token);
    router.replace('/');
  });
  return (
    <Screen>
      <Row style={{ marginTop: 28 }}><Logo size={40} /><T size={22} w={600}>EaaS Nexus</T></Row>
      <T head size={34} w={600} style={{ marginTop: 18 }}>Sign in</T>
      <Input label="Email" value={email} onChangeText={setEmail} error={act.fields.email} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" />
      <Input label="Password" value={password} onChangeText={setPassword} error={act.fields.password} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={go} />
      {act.message}
      <Button label="Sign in" busy={act.busy} onPress={go} />
      <View style={{ gap: 10, marginTop: 14 }}><T color="mute">New here? Get an estimate and create your account on our website.</T><Button quiet label="Get an estimate" onPress={() => Linking.openURL(`${WEB}/start`)} /></View>
    </Screen>
  );
}
