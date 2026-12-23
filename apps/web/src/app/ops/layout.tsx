'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/ui/icons';
import { Brand, TopRight, useMe, Wait } from '@/ui/parts';

const NAV: [IconName, string, string][] = [['home', 'Today', '/ops'], ['people', 'Homes', '/ops/homes'], ['tool', 'Visits and installs', '/ops/visits'], ['box', 'Materials and prices', '/ops/materials'], ['help', 'Requests', '/ops/tickets']];

export default function OpsLayout({ children }: { children: ReactNode }) {
  const path = usePathname() ?? '';
  const me = useMe('ops');
  if (!me) return <Wait />;
  const on = (href: string) => (href === '/ops' ? path === href : path.startsWith(href) || (href === '/ops/homes' && path.startsWith('/ops/sites')));
  return (
    <div className="ops">
      <aside><Brand href="/ops" /><nav aria-label="Main" className="opsnav">{NAV.map(([i, t, href]) => <Link key={href} href={href} className={`nav${on(href) ? ' on' : ''}`} aria-current={on(href) ? 'page' : undefined}><Icon name={i} />{t}</Link>)}</nav></aside>
      <div className="opsmain"><div style={{ display: 'flex', marginBottom: 12 }}><TopRight me={me} /></div><main>{children}</main></div>
    </div>
  );
}
