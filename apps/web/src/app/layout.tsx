import type { Metadata, Viewport } from 'next';
import { Anek_Latin } from 'next/font/google';
import './globals.css';

const font = Anek_Latin({ subsets: ['latin'], variable: '--font', weight: ['400', '500', '600', '700'] });

export const metadata: Metadata = {
  title: { default: 'EaaS Nexus: solar on your roof, on subscription', template: '%s | EaaS Nexus' },
  description: 'We own, fit and look after the panels, battery, cooling and EV charger. You pay one monthly subscription.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#1746D1' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={font.variable} suppressHydrationWarning>
      <head>
        {/* Sets the saved theme before the first paint. Light unless the person chose dark. */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.theme==='dark')document.documentElement.dataset.theme='dark'}catch{}" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
