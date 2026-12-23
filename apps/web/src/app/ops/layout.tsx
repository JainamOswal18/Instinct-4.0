'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/ui/icons';
import { Brand, Stale, TopRight, useMe, Wait } from '@/ui/parts';

/** The last name is the short one for the phone's tab bar. */
const NAV: [IconName, string, string, string][] = [['home', 'Today', '/ops', 'Today'], ['people', 'Homes', '/ops/homes', 'Homes'], ['tool', 'Visits and installs', '/ops/visits', 'Visits'], ['box', 'Materials and prices', '/ops/materials', 'Prices'], ['help', 'Requests', '/ops/tickets', 'Requests']];
const TEAM: (typeof NAV)[number] = ['user', 'Team', '/ops/team', 'Team'];

export default function OpsLayout({ children }: { children: ReactNode }) {
  const path = usePathname() ?? '';
  const { me, error: lost } = useMe('ops');
  if (!me) return <Wait error={lost} />;
  const on = (href: string) => (href === '/ops' ? path === href : path.startsWith(href) || (href === '/ops/homes' && path.startsWith('/ops/sites')));
  return (
    <div className="ops">
      <aside><Brand href="/ops" /><nav aria-label="Main" className="opsnav tabs">{(me.user.role === 'ADMIN' ? [...NAV, TEAM] : NAV).map(([i, t, href, short]) => <Link key={href} href={href} className={`nav${on(href) ? ' on' : ''}`} aria-current={on(href) ? 'page' : undefined}><Icon name={i} /><span className="long">{t}</span><span className="short">{short}</span></Link>)}</nav></aside>
      <div className="opsmain hastabs"><div className="opstop" style={{ display: 'flex', marginBottom: 12 }}><TopRight me={me} /></div><Stale error={lost} /><main>{children}</main></div>
    </div>
  );
}
