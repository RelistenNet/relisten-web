import { useSyncExternalStore } from 'react';
import { z } from 'zod/v4';
import { SIGN_IN_PROVIDERS, type SignInProvider } from '@/domain/account';
import { readStorage, writeStorage } from '@/lib/browserStorage';

/**
 * Which provider this browser last started a sign-in with, so the sign-in page
 * can mark it: Apple and Google sign-ins are separate Relisten accounts, and
 * picking the other one makes a second account. Recorded on click, as the web
 * never learns which provider the session came from. Per-browser, best-effort.
 */

const KEY = 'lastSignInProvider';
const Provider = z.enum(SIGN_IN_PROVIDERS);

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) onChange();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

const snapshot = () => readStorage(KEY);
const serverSnapshot = () => null;

/** Null on the server, before hydration, and when nothing (valid) is stored. */
export function useLastSignInProvider(): SignInProvider | null {
  return Provider.safeParse(useSyncExternalStore(subscribe, snapshot, serverSnapshot)).data ?? null;
}

export const rememberSignInProvider = (provider: SignInProvider) => writeStorage(KEY, provider);
