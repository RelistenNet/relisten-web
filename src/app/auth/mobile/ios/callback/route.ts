import { themeCookie } from '@/lib/themeCookie';
import page from './recovery.html?raw';
import { stylesheet } from './styles';

// Keep this response outside the app shell. No analytics, subresources or
// server-rendered callback values on the page that receives the one-time code.
export function GET() {
  const nonce = crypto.randomUUID();
  const theme = themeCookie.get();
  const html = page
    .replace('__THEME__', theme === 'light' || theme === 'dark' ? theme : 'system')
    .replaceAll('__NONCE__', nonce)
    .replace('__STYLES__', () => stylesheet);
  return new Response(html, {
    headers: {
      'cache-control': 'private, no-store',
      'content-security-policy': `default-src 'none'; font-src data:; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      'content-type': 'text/html; charset=utf-8',
      'referrer-policy': 'no-referrer',
      'x-robots-tag': 'noindex, nofollow, noarchive',
    },
  });
}
