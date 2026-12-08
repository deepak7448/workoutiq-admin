import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { t } from '@/shared/copy';
import { Providers } from '@/shared/layout/Providers';
import './tokens.css';
import './globals.css';
import '@/shared/ui/ui.css';
import '@/shared/ui/styles/people.css';
import '@/shared/ui/styles/catalog.css';
import '@/shared/ui/styles/anatomy.css';
import '@/shared/ui/styles/content.css';
import '@/shared/layout/layout.css';

/* Plus Jakarta Sans (matched with travel frontend). */
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-jakarta',
});

export const metadata: Metadata = {
  title: { template: `%s · ${t('common.app_name')}`, default: t('common.app_name') },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { colorScheme: 'dark' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={jakarta.variable}>
      <body suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
