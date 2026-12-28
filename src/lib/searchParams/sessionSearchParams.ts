import { defineSearchParams } from '@timber-js/app/search-params';
import { href } from '@timber-js/app/routes';
import { z } from 'zod/v4';
import { SIGN_IN_PROVIDERS, type SignInProvider } from '@/domain/account';

/**
 * `return_to` on the User Service's browser-session routes. Those paths are served
 * same-origin by Traefik, the preview gateway or `pnpm dev:session`, not by timber
 * routes, so `href()` can't type them; the query still goes through this definition.
 */
export const sessionReturnSearchParams = defineSearchParams({ return_to: z.string() });

const startSearchParams = defineSearchParams({
  return_to: z.string(),
  provider: z.enum(SIGN_IN_PROVIDERS),
  select_account: z.stringbool().optional(),
});

/**
 * Starts sign-in with `provider`, coming back to `returnTo`. Only the sign-in page
 * links here: everything else sends the visitor to `signInHref`, where they choose.
 * `selectAccount` asks Google for its account chooser (after Switch Account).
 */
export const providerSignInHref = (
  provider: SignInProvider,
  returnTo: string,
  selectAccount = false
) =>
  startSearchParams.href('/auth/session/start', {
    return_to: returnTo,
    provider,
    select_account: selectAccount || undefined,
  });

const ORIGIN = 'https://relisten.invalid';

/**
 * A path on this site, as the User Service's ApplicationReturnPath accepts it:
 * one leading slash, no backslash, control character or fragment, and still on
 * this origin once a browser resolves it. Browsers strip tabs and newlines, so
 * "/\t/evil.com" would otherwise become "//evil.com". It is rendered as a link
 * (Back), so this is checked here, not left to the User Service.
 */
export function isSameOriginPath(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//') || /[\\\p{Cc}]/u.test(path)) return false;
  try {
    const url = new URL(path, ORIGIN);
    return url.origin === ORIGIN && url.hash === '' && !path.includes('#');
  } catch {
    return false;
  }
}

/** Anything but a same-origin path parses to undefined (timber's search params never throw). */
const SameOriginPath = z.string().max(2048).refine(isSameOriginPath);

/**
 * `/account`, signed out. `return_to`: where to go back to once signed in.
 * `select_account`: the visitor just chose Switch Account. `deleted`: they just
 * deleted their account.
 */
export const accountSearchParams = defineSearchParams({
  return_to: SameOriginPath.optional(),
  select_account: z.stringbool().optional(),
  deleted: z.stringbool().optional(),
});

/**
 * Relisten's sign-in page (/account), returning to `returnTo` once signed in. A
 * plain link (no client JS); every Sign In goes here so the visitor picks Apple
 * or Google.
 */
export const signInHref = (returnTo: string) =>
  accountSearchParams.href('/account', { return_to: returnTo });

/** Where Switch Account lands once the old session is gone: the sign-in page, with Google's chooser. */
export const switchAccountReturnHref = () =>
  accountSearchParams.href('/account', { return_to: href('/account'), select_account: true });
