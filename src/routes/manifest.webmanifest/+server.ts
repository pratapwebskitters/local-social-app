import { json } from '@sveltejs/kit';
import { t } from '$lib/i18n';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals: { locale } }) => json({
  id: './',
  name: t('appName', locale),
  short_name: t('pwaShortName', locale),
  lang: locale,
  start_url: './',
  scope: './',
  display: 'standalone',
  background_color: '#f3f8f5',
  theme_color: '#135341',
  icons: [192, 512].map((size) => ({
    src: `icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png'
  }))
}, { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'private, no-store' } });
