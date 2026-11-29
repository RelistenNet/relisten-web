// Mirrors the parts of Relisten.Accounts.Contracts (RelistenApi) that the web reads.

/** Only the fields the web reads; the contract has more. */
export interface AccountProfile {
  username: string;
  /** Sent back with a rename, so a change made elsewhere since isn't overwritten. */
  username_version: number;
  /** The username was generated at sign-up and the listener hasn't kept or changed it yet. */
  username_review_needed: boolean;
  /** ISO time before which a rename is refused (30 days after the last); null when it isn't. */
  username_change_available_at: string | null;
}

/** Username rules, as the User Service checks them (UsernamePolicy). */
export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;

/**
 * The outcome of a rename (or keeping the generated name). `forbidden`: a web
 * session from before renames were allowed on web, or a CSRF failure; signing in
 * again fixes both.
 */
export type UsernameChangeResult =
  | { kind: 'changed'; username: string }
  | { kind: 'invalid' }
  | { kind: 'taken' }
  | { kind: 'too-soon'; retryAt: string | null }
  | { kind: 'stale' }
  | { kind: 'expired' }
  | { kind: 'forbidden' }
  | { kind: 'unavailable' };

/** The outcome of asking to delete the account. */
export type AccountDeletionResult =
  | { kind: 'deleting' }
  | { kind: 'expired' }
  | { kind: 'forbidden' }
  | { kind: 'unavailable' };

/** The ways to sign in, as the User Service's `/auth/session/start?provider=` names them. */
export const SIGN_IN_PROVIDERS = ['apple', 'google'] as const;
export type SignInProvider = (typeof SIGN_IN_PROVIDERS)[number];

export interface SessionNavigation {
  navigation_url: string;
}

/**
 * The outcome of a sign-out or switch-account. `navigate` goes on to the auth
 * host; `expired` means the session was already gone; `rejected` is a CSRF or
 * origin failure on a live session; `unavailable` is an outage.
 */
export type SessionNavigationResult =
  | { kind: 'navigate'; url: string }
  | { kind: 'expired' }
  | { kind: 'rejected' }
  | { kind: 'unavailable' };
