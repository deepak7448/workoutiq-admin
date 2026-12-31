import { SpeedInsights } from '@vercel/speed-insights/next';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { t } from '@/shared/copy';
import { Providers } from '@/shared/layout/Providers';
import './tokens.css';
import './globals.css';
// the date picker's standard calendar layout (DateField themes its --rdp-* variables in forms.css)
import 'react-day-picker/style.css';
import '@/shared/ui/styles/controls.css';
import '@/shared/ui/styles/forms.css';
import '@/shared/ui/styles/surfaces.css';
import '@/shared/ui/styles/tables.css';
import '@/shared/ui/styles/charts.css';
import '@/shared/ui/styles/states.css';
import '@/shared/ui/styles/overlays.css';
import '@/shared/ui/styles/preview.css';
import '@/shared/ui/styles/people.css';
import '@/shared/ui/styles/catalog.css';
import '@/shared/ui/styles/anatomy.css';
import '@/shared/ui/styles/content.css';
import '@/shared/layout/layout.css';
import '@/shared/ui/styles/dashboard.css';

/* Open Sans (googlefonts/opensans v3.003, SIL OFL, licence in src/fonts/OFL-OpenSans.txt), bundled: the CSP allows no
   external requests. One variable woff2 cut to wght 400-700 (the weights the CSS uses) and Latin + Latin Extended-A
   (36.9 kB; the full font is 532 kB). Open Sans has no rupee sign, so U+20B9 is Noto Sans's (same design family, OFL),
   added with its Regular-to-ExtraBold weight variation for the plan prices. */
const openSans = localFont({
  src: '../fonts/OpenSans-Variable.woff2',
  weight: '400 700',
  display: 'swap',
  variable: '--font-open-sans',
});

export const metadata: Metadata = {
  title: { template: `%s · ${t('common.app_name')}`, default: t('common.app_name') },
  robots: { index: false, follow: false },
};

// both themes (public/theme-init.js picks one before the first paint); dark first, as the design system
export const viewport: Viewport = { colorScheme: 'dark light' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // data-theme is set by public/theme-init.js before React hydrates
    <html lang="en-IN" className={openSans.variable} suppressHydrationWarning>
      <head>
        {/* blocking on purpose: it must run before the first paint, or the wrong theme flashes (0.9 kB, cached) */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts -- the one script that has to block */}
        <script src="/theme-init.js" />
      </head>
      <body suppressHydrationWarning>
        <Providers>{children}</Providers>
        <SpeedInsights />
      </body>
    </html>
  );
}
