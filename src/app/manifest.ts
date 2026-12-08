import type { MetadataRoute } from 'next';
import { t } from '@/shared/copy';
import { BRAND_BG } from '@/shared/ui/brand.generated';

/* /manifest.webmanifest (Next metadata file convention). Icons are the brand set, copied in by tools/sync.mjs
   (public/icon-192.png, public/icon-512.png); both are opaque and maskable-safe (brand README), so 512 is also
   declared maskable. It is listed twice ("any", then "maskable") because Next's Manifest type only takes one purpose
   per entry; browsers treat that the same as purpose "any maskable". Theme and background are the dark page colour --bg, generated from tokens-v1.css. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: t('common.app_name'),
    short_name: t('shell.brand_name'),
    start_url: '/',
    display: 'standalone',
    theme_color: BRAND_BG,
    background_color: BRAND_BG,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
