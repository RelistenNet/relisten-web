// The browser's line to the User Service's library API (docs/favorites.md), over
// the shared client: a CSRF token per write, timeouts, and retries in transit.
// A batch's mutation IDs make a retry idempotent: the server replays its answer.

import {
  type FavoriteMutationBatchResponseWire,
  type FavoriteMutationWire,
  type FavoriteSnapshotWire,
  type LibraryChangesWire,
  MUTATION_REFUSAL_CODES,
  SYNC_CURSOR_EXPIRED,
} from '@/domain/favorites';
import { userServiceLibraryChangesParams } from '@/lib/searchParams/userServiceSearchParams';
import { createUserServiceClient } from '@/lib/session/userServiceClient';

type FavoriteErrorKind =
  /** No session, or it expired. */
  | 'signed-out'
  /** The server refused a mutation in the batch: retrying it won't help. */
  | 'refused'
  /** `/api/user/v1/library/changes` no longer has the cursor: take a new snapshot. */
  | 'cursor-expired'
  /** The network, a timeout, a rate limit, or the server, after retries. */
  | 'unavailable';

export class FavoriteSyncError extends Error {
  constructor(
    readonly kind: FavoriteErrorKind,
    readonly detail?: string,
    /** The mutations a refusal names, when it names them. */
    readonly mutationIds: string[] = []
  ) {
    super(detail ?? kind);
  }
}

type Problem = {
  code?: string;
  detail?: string;
  conflicting_mutation_ids?: string[];
};

const REFUSALS = new Set<string>(MUTATION_REFUSAL_CODES);

async function errorFor(res: Response): Promise<FavoriteSyncError> {
  const problem = (await res.json().catch(() => ({}))) as Problem;
  if (res.status === 401 || res.status === 403) return new FavoriteSyncError('signed-out');
  if (res.status === 410 && problem.code === SYNC_CURSOR_EXPIRED)
    return new FavoriteSyncError('cursor-expired');
  if (problem.code && REFUSALS.has(problem.code))
    return new FavoriteSyncError('refused', problem.detail, problem.conflicting_mutation_ids);
  // A timeout or a rate limit passes; any other 4xx is about the request, so
  // sending it again won't help: the store finds the mutation it's about.
  if (res.status === 408 || res.status === 429 || res.status >= 500)
    return new FavoriteSyncError('unavailable', problem.detail);
  return new FavoriteSyncError('refused', problem.detail);
}

export type FavoritesTransport = {
  snapshot(): Promise<FavoriteSnapshotWire>;
  /** One page of changes after `cursor`. */
  changes(cursor: string): Promise<LibraryChangesWire>;
  mutate(mutations: FavoriteMutationWire[]): Promise<FavoriteMutationBatchResponseWire>;
};

export function createFavoritesTransport(
  options: { fetch?: typeof globalThis.fetch; origin?: string } = {}
): FavoritesTransport {
  const { read, write } = createUserServiceClient({
    ...options,
    errorFor,
    unavailable: () => new FavoriteSyncError('unavailable'),
  });
  return {
    snapshot: () => read('/api/user/v1/library/snapshot'),
    changes: (cursor) =>
      read(userServiceLibraryChangesParams.href('/api/user/v1/library/changes', { after: cursor })),
    mutate: (mutations) =>
      write('/api/user/v1/library/favorite-mutations:batch', { contract_version: 1, mutations }),
  };
}
