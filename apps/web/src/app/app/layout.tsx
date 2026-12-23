'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { shortDate } from '@/lib/api';
import { useMe, Brand, Stale, TopRight, Wait } from '@/ui/parts';
import { Icon, type IconName } from '@/ui/icons';
import { SiteContext, useMySite } from '@/ui/site';

const NAV: [string, string, IconName][] = [['/app', 'Home', 'home'], ['/app/energy', 'Energy', 'bolt'], ['/app/bills', 'Bills', 'bill'], ['/app/plan', 'My plan', 'doc'], ['/app/care', 'Care', 'tool'], ['/app/help', 'Help', 'help']];
const ACCOUNT: [IconName, string, string][] = [['user', 'My details', '/app/profile'], ['doc', 'Documents', '/app/documents'], ['bill', 'Payment and autopay', '/app/bills#autopay'], ['move', 'Moving home', '/app/moving']];

export default function CustomerLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { me, error: lost } = useMe('customer');
  const { site, homes, pick, error } = useMySite(Boolean(me));
  if (!me) return <Wait error={lost} />;
  const on = (href: string) => path === href || (href === '/app/plan' && (path === '/app/review' || path === '/app/agreement'));
  return (
    <>
      <header style={{ borderBottom: '1px solid var(--line)' }}>
        <div className="row" style={{ maxWidth: 1280, margin: '0 auto', padding: '8px 18px', gap: '8px 24px' }}>
          <Brand href="/app" />
          <nav aria-label="Main" className="topnav tabs">{NAV.map(([href, t, icon]) => <Link key={href} href={href} className={`nav${on(href) ? ' on' : ''}`} aria-current={on(href) ? 'page' : undefined}><Icon name={icon} />{t}</Link>)}</nav>
          <TopRight me={me}>{ACCOUNT.map(([i, t, href]) => <Link key={t} className="nav" href={i === 'bill' && !site?.contract ? '/app/profile' : href}><Icon name={i} />{t}</Link>)}{homes.length > 1 && homes.map((h) => <button key={h.id} type="button" className={`nav${h.id === site?.id ? ' on' : ''}`} style={{ width: '100%', textAlign: 'left' }} onClick={() => pick(h.id)}><Icon name="home" />{h.status === 'ENDED' || h.status === 'CANCELLED' ? 'Earlier plan' : 'This home'}, {shortDate(h.createdAt)}</button>)}</TopRight>
        </div>
      </header>
      <Stale error={lost} />
      {site ? <SiteContext value={{ site, me }}><main className="hastabs">{children}</main></SiteContext> : <Wait error={error} />}
    </>
  );
}
