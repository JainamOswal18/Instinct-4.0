'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useMe, Brand, TopRight, Wait } from '@/ui/parts';
import { Icon, type IconName } from '@/ui/icons';
import { SiteContext, useMySite } from '@/ui/site';

const NAV: [string, string, IconName][] = [['/app', 'Home', 'home'], ['/app/energy', 'Energy', 'bolt'], ['/app/bills', 'Bills', 'bill'], ['/app/plan', 'My plan', 'doc'], ['/app/care', 'Care', 'tool'], ['/app/help', 'Help', 'help']];
const ACCOUNT: [IconName, string, string][] = [['user', 'My details', '/app/profile'], ['doc', 'Documents', '/app/plan#documents'], ['bill', 'Payment and autopay', '/app/bills'], ['move', 'Moving home', '/app/plan#changes']];

export default function CustomerLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const me = useMe('customer');
  const { site, error } = useMySite(Boolean(me));
  if (!me) return <Wait />;
  const on = (href: string) => path === href || (href === '/app/plan' && (path === '/app/review' || path === '/app/agreement'));
  return (
    <>
      <header style={{ borderBottom: '1px solid var(--line)' }}>
        <div className="row" style={{ maxWidth: 1280, margin: '0 auto', padding: '8px 18px', gap: '8px 24px' }}>
          <Brand href="/app" />
          <nav aria-label="Main" className="topnav tabs">{NAV.map(([href, t, icon]) => <Link key={href} href={href} className={`nav${on(href) ? ' on' : ''}`} aria-current={on(href) ? 'page' : undefined}><Icon name={icon} />{t}</Link>)}</nav>
          <TopRight me={me}>{ACCOUNT.map(([i, t, href]) => <Link key={t} className="nav" href={href}><Icon name={i} />{t}</Link>)}</TopRight>
        </div>
      </header>
      {site ? <SiteContext value={{ site, me }}><main className="hastabs">{children}</main></SiteContext> : <Wait error={error} />}
    </>
  );
}
