'use server';

import { ActionError, createActionClient, redirect, revalidatePath } from '@timber-js/app/server';
import { href } from '@timber-js/app/routes';
import { z } from 'zod/v4';
import { USERNAME_PATTERN, type UsernameChangeResult } from '@/domain/account';
import { changeUsername, deleteAccount, getCurrentUser } from '@/data/session';
import { accountSearchParams } from '@/lib/searchParams/sessionSearchParams';

/**
 * Account management on /account: rename, keep the generated name, delete. Each
 * reads the signed-in account first; signed out (or the session gone meanwhile),
 * the visitor lands on /account, which asks them to sign in. A refusal comes back
 * as an ActionError code, shown by the form (ACCOUNT_ERRORS in AccountSettings).
 */
const accountAction = createActionClient({
  middleware: async () => {
    const user = await getCurrentUser().catch(() => {
      throw new ActionError('UNAVAILABLE');
    });
    if (!user) redirect(href('/account'));
    return { user };
  },
});

/** A rename's outcome: the page again on success, the reason otherwise. */
function settle(result: UsernameChangeResult) {
  switch (result.kind) {
    case 'changed':
      return revalidatePath(href('/account'));
    case 'expired':
      return redirect(href('/account'));
    case 'too-soon':
      throw new ActionError('TOO_SOON', { retryAt: result.retryAt });
    default:
      throw new ActionError(result.kind.toUpperCase().replace('-', '_'));
  }
}

export const renameAccount = accountAction
  .schema(
    z.object({
      username: z
        .string()
        .trim()
        .regex(USERNAME_PATTERN, 'Use 3–30 letters, numbers or underscores.'),
    })
  )
  .action(async ({ input, ctx }) =>
    settle(await changeUsername(ctx.user.username_version, input.username))
  );

/** Keep the generated username: sending it back marks it reviewed, with no cooldown. */
export const keepUsername = accountAction
  .schema(z.object({}))
  .action(async ({ ctx }) =>
    settle(await changeUsername(ctx.user.username_version, ctx.user.username))
  );

/**
 * Delete the account. The listener types their username to confirm, so a stray
 * submit (or a forged one without it) does nothing.
 */
export const deleteOwnAccount = accountAction
  .schema(z.object({ confirm: z.string().trim() }))
  .action(async ({ input, ctx }) => {
    if (input.confirm !== ctx.user.username) throw new ActionError('CONFIRM_MISMATCH');
    const result = await deleteAccount();
    switch (result.kind) {
      case 'deleting':
        return redirect(accountSearchParams.href('/account', { deleted: true }));
      case 'expired':
        return redirect(href('/account'));
      default:
        throw new ActionError(result.kind.toUpperCase());
    }
  });
