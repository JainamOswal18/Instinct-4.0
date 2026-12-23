import { Brand } from '@/ui/parts';

export default function Engineer() {
  return (
    <main className="wrap col" style={{ gap: 18 }}>
      <Brand />
      <h1 style={{ marginTop: 40 }}>Use the phone app for visits</h1>
      <p style={{ maxWidth: '36em' }}>Site visits and installations are done in the EaaS Nexus phone app, because it keeps working when there is no signal. Sign in there with the same email and password.</p>
    </main>
  );
}
