'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useMe, Brand, TopRight, Wait } from '@/ui/parts';
import { Icon, type IconName } from '@/ui/icons';
import { SiteContext, useMySite } from '@/ui/site';

const NAV = [['/app', 'Home'], ['/app/energy', 'Energy'], ['/app/bills', 'Bills'], ['/app/plan', 'My plan'], ['/app/care', 'Care'], ['/app/help', 'Help']];
const ACCOUNT: [IconName, string, string][] = [['user', 'My details', '/app/profile'], ['doc', 'Documents', '/app/plan#documents'], ['bill', 'Payment and autopay', '/app/bills'], ['move', 'Moving home', '/app/plan#changes']];

export default function CustomerLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const me = useMe('customer');
  const { site, error } = useMySite(Boolean(me));
  if (!me) return <Wait />;
  return (
    <>
      <header style={{ borderBottom: '1px solid var(--line)' }}>
        <div className="row" style={{ maxWidth: 1280, margin: '0 auto', padding: '12px 24px', gap: '8px 24px' }}>
          <Brand href="/app" />
          <nav aria-label="Main" className="topnav">{NAV.map(([href, t]) => <Link key={href} href={href} className={`nav${path === href ? ' on' : ''}`} aria-current={path === href ? 'page' : undefined}>{t}</Link>)}</nav>
          <TopRight me={me}>{ACCOUNT.map(([i, t, href]) => <Link key={t} className="nav" href={href}><Icon name={i} />{t}</Link>)}</TopRight>
        </div>
      </header>
      {site ? <SiteContext value={{ site, me }}><main>{children}</main></SiteContext> : <Wait error={error} />}
    </>
  );
}
