'use client';

import { useActionState } from 'react';
import { readFormErrors } from '@timber-js/app/client';
import { deleteOwnAccount, keepUsername, renameAccount } from './accountActions';

// The account page's forms. Each works without JS (a plain POST that renders the
// page again) and adds pending state and inline errors with it.

const retryDate = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** What a refused account action's ActionError code means to the listener. */
function accountError(
  server: { code: string; data?: Record<string, unknown> } | null,
  action: 'change your username' | 'delete your account'
): string | null {
  if (!server) return null;
  switch (server.code) {
    case 'TAKEN':
      return 'That username is taken.';
    case 'INVALID':
      return 'That username isn’t allowed. Use 3–30 letters, numbers or underscores.';
    case 'TOO_SOON': {
      const at = typeof server.data?.retryAt === 'string' ? new Date(server.data.retryAt) : null;
      return at
        ? `You can change your username once every 30 days. Try again on ${retryDate.format(at)}.`
        : 'You can change your username once every 30 days.';
    }
    case 'STALE':
      return 'Your username was changed somewhere else. Reload the page and try again.';
    case 'FORBIDDEN':
      return `Sign out and back in to ${action} here.`;
    case 'CONFIRM_MISMATCH':
      return 'Type your username exactly to confirm.';
    default:
      return 'The account service is temporarily unavailable. Try again in a moment.';
  }
}

const INPUT = `
  h-10 w-full min-w-0 rounded-lg border border-hairline bg-surface px-3 text-base
  outline-none focus:border-relisten-500
`;
const BUTTON = `
  h-10 flex-none rounded-lg border border-hairline bg-surface-raised px-4 text-sm font-medium
  transition-colors hover:bg-surface-hover disabled:opacity-50
`;

/**
 * Rename. `lockedUntil`: the formatted date a rename is allowed again, while the
 * 30-day cooldown runs; the field is then read-only.
 */
export function UsernameForm({
  username,
  lockedUntil,
}: {
  username: string;
  lockedUntil: string | null;
}) {
  const [result, action, pending] = useActionState(renameAccount, null);
  const errors = readFormErrors(result);
  const message = errors.field('username') ?? accountError(errors.server, 'change your username');
  const submitted = result?.submittedValues?.username;

  return (
    <form action={action} className="flex flex-col gap-2">
      <label htmlFor="username" className="font-medium">
        Username
      </label>
      <div className="flex gap-2">
        <input
          id="username"
          name="username"
          defaultValue={typeof submitted === 'string' ? submitted : username}
          readOnly={!!lockedUntil}
          required
          minLength={3}
          maxLength={30}
          pattern="[A-Za-z0-9_]+"
          autoComplete="username"
          spellCheck={false}
          aria-invalid={!!message || undefined}
          aria-describedby="username-help"
          className={INPUT}
        />
        <button type="submit" disabled={pending || !!lockedUntil} className={BUTTON}>
          {pending ? 'Saving…' : 'Save'}
        </button>
      </div>
      {message ? (
        <p id="username-help" role="alert" className="mb-0 text-sm text-destructive">
          {message}
        </p>
      ) : (
        <p id="username-help" className="mb-0 text-sm text-text-muted">
          {lockedUntil
            ? `You can change it again on ${lockedUntil}.`
            : 'Shown on playlists you publish. 3–30 letters, numbers or underscores; you can change it once every 30 days.'}
        </p>
      )}
    </form>
  );
}

/** Keep the generated username, from the review banner. */
export function KeepUsernameButton() {
  const [result, action, pending] = useActionState(keepUsername, null);
  const message = accountError(readFormErrors(result).server, 'change your username');
  return (
    <form action={action}>
      <button type="submit" disabled={pending} className={BUTTON}>
        {pending ? 'Saving…' : 'Keep It'}
      </button>
      {message && <p className="mt-1 mb-0 text-sm text-destructive">{message}</p>}
    </form>
  );
}

/** Delete the account, confirmed by typing the username. */
export function DeleteAccountForm({ username }: { username: string }) {
  const [result, action, pending] = useActionState(deleteOwnAccount, null);
  const message = accountError(readFormErrors(result).server, 'delete your account');
  return (
    <form action={action} className="flex flex-col gap-2">
      <label htmlFor="delete-confirm" className="text-sm text-text-secondary">
        Type <strong className="text-text-primary">{username}</strong> to confirm.
      </label>
      <div className="flex gap-2">
        <input
          id="delete-confirm"
          name="confirm"
          required
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!message || undefined}
          className={INPUT}
        />
        <button
          type="submit"
          disabled={pending}
          className="
            h-10 flex-none rounded-lg bg-destructive px-4 text-sm font-medium text-white
            transition-opacity hover:opacity-90 disabled:opacity-50
          "
        >
          {pending ? 'Deleting…' : 'Delete Account'}
        </button>
      </div>
      {message && (
        <p role="alert" className="mb-0 text-sm text-destructive">
          {message}
        </p>
      )}
    </form>
  );
}
