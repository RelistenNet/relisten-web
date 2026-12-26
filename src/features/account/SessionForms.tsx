'use client';

import { useActionState } from 'react';
import { signOut, switchAccount, type SessionFormState } from './actions';

export const SESSION_ERRORS: Record<NonNullable<SessionFormState>['error'], string> = {
  rejected: 'The account service rejected the request. Reload and try again.',
  unavailable: 'The account service is temporarily unavailable.',
};

function SessionButton({
  action,
  label,
  pendingLabel,
}: {
  action: typeof signOut;
  label: string;
  pendingLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction}>
      <button
        type="submit"
        disabled={pending}
        className="
          h-10 rounded-lg border border-hairline bg-surface-raised px-4 text-sm font-medium
          transition-colors hover:bg-surface-hover disabled:opacity-50
        "
      >
        {pending ? pendingLabel : label}
      </button>
      {state && <p className="mt-1 mb-0 text-sm text-destructive">{SESSION_ERRORS[state.error]}</p>}
    </form>
  );
}

/** Plain forms: they work without JS, and add pending state and errors with it. */
export default function SessionForms() {
  return (
    <div className="flex flex-wrap gap-2">
      <SessionButton action={switchAccount} label="Switch Account" pendingLabel="Switching…" />
      <SessionButton action={signOut} label="Sign Out" pendingLabel="Signing Out…" />
    </div>
  );
}
