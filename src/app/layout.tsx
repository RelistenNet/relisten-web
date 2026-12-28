import dns from 'node:dns';
import React from 'react';
import type { LayoutOptions, Metadata } from '@timber-js/app/server';
import Providers from './Providers';
import PrimaryArtists from '@/shell/PrimaryArtists';
import PreviewIndicator from '@/shell/PreviewIndicator';
import { getDeploymentEnvironment, metadataBase } from '@/lib/deployment/server';
import { appleTouchIcon, brandIcon } from '@/lib/brand';
import { roboto } from '../fonts';
import { sessionCookie } from '@/lib/session/sessionCookie';
import { themeCookie } from '../lib/themeCookie';

// https://github.com/node-fetch/node-fetch/issues/1624#issuecomment-1407717012
dns.setDefaultResultOrder('ipv4first');

import '../styles/globals.css';

// Rendered once per document, and again only when the theme or session changes.
export const layoutOptions = {
  lifetime: 'document',
  key: { cookies: [themeCookie, sessionCookie] },
} satisfies LayoutOptions;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const deployment = getDeploymentEnvironment();
  const theme = themeCookie.get();
  const dataTheme = theme === 'light' || theme === 'dark' ? theme : undefined;
  return (
    <html
      lang="en"
      className={roboto.className}
      data-theme={dataTheme}
      data-relisten-session={sessionCookie.get() ? '1' : undefined}
      data-relisten-client-key={process.env.RELISTEN_BROWSER_CLIENT_KEY}
    >
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="apple-itunes-app" content="app-id=715886886" />
        <link rel="icon" type="image/png" sizes="256x256" href={brandIcon} />
        <link rel="apple-touch-icon" sizes="180x180" href={appleTouchIcon} />
      </head>
      <body>
        <PreviewIndicator deployment={deployment} />
        {/* In the root, so every document seeds it: client navigations omit
            the rows and reuse the document's copy. */}
        <PrimaryArtists>
          <Providers>{children}</Providers>
        </PrimaryArtists>
      </body>
    </html>
  );
}

// A function: the deployment is known when it runs, not when the module loads.
export const metadata = (): Metadata => ({
  metadataBase: metadataBase(),
  title: {
    template: '%s | Relisten',
    default: 'Relisten',
  },
});
