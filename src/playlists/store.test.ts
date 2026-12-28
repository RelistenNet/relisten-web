import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { op, shape } from '@/domain/__fixtures__/playlists';
import { applyOp, applyOps } from '@/domain/playlistOps';
import type {
  PlaylistBatchResponseWire,
  PlaylistContent,
  PlaylistOp,
  PlaylistOperationWire,
  PlaylistSnapshotWire,
} from '@/domain/playlists';
import { createDraftStore, MAX_BATCH_OPS, nextBatch, type Queued } from './store';
import { PlaylistWriteError, type PlaylistTransport } from './transport';

const content: PlaylistContent = {
  playlistId: 'playlist_x',
  generation: 'g',
  revision: 1,
  name: 'Mix',
  segments: [
    { id: 's1', entries: [{ id: 'e1', trackId: 't1' }] },
    { id: 's2', description: 'Set two', entries: [{ id: 'e2', trackId: 't2' }] },
  ],
};

/** A server that applies batches with the shared evaluator, or answers as told. */
function fakeServer(start = content) {
  let server = start;
  const batches: { ops: PlaylistOperationWire[]; expected?: number }[] = [];
  const failures: PlaylistWriteError[] = [];
  const transport: PlaylistTransport = {
    library: vi.fn(),
    create: vi.fn(),
    publish: vi.fn(),
    setArchived: vi.fn(),
    report: vi.fn(),
    follow: vi.fn(),
    unfollow: vi.fn(),
    copy: vi.fn(),
    snapshot: vi.fn(
      async () =>
        ({
          history_generation: 'g',
          playlist_id: server.playlistId,
          revision: server.revision,
          archived: false,
          metadata: { name: server.name, description: server.description },
          updated_at: '',
          segments: server.segments.map((s, i) => ({
            segment_id: s.id,
            rank: String(i),
            description: s.description,
            entries: s.entries.map((e, j) => ({
              entry_id: e.id,
              track_id: e.trackId,
              rank: String(j),
              description: e.description,
            })),
          })),
        }) satisfies PlaylistSnapshotWire
    ),
    batch: vi.fn(async (_id, ops: PlaylistOperationWire[], expected?: number) => {
      batches.push({ ops, expected });
      const failure = failures.shift();
      if (failure) throw failure;
      if (expected !== undefined && expected !== server.revision)
        throw new PlaylistWriteError('conflict');
      // Each operation's status, as the server reports it (a skipped one changes nothing).
      let next = server;
      const statuses = ops.map((o) => {
        const result = applyOp(next, o);
        next = result.content;
        return result.status;
      });
      server = { ...next, revision: server.revision + 1 };
      return {
        contract_version: 1,
        history_generation: 'g',
        head_revision: server.revision,
        results: ops.map((o, i) => ({
          operation_id: o.operation_id,
          status: statuses[i],
          revision: server.revision,
        })),
      } satisfies PlaylistBatchResponseWire;
    }),
  };
  return {
    transport,
    batches,
    failNext: (e: PlaylistWriteError) => failures.push(e),
    get server() {
      return server;
    },
    /** Someone else's edit, straight to the server. */
    external(o: PlaylistOp) {
      server = { ...applyOps(server, [o]), revision: server.revision + 1 };
    },
  };
}

function ids() {
  let n = 0;
  return (prefix: string) => `${prefix}_${++n}`;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** Lets queued microtasks and the fake server's promises run. */
const settle = () => vi.advanceTimersByTimeAsync(0);

describe('createDraftStore', () => {
  it('shows an edit at once and sends structural edits right away', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    store.edit(op('move_entry', { entry_id: 'e2', destination: { segment_id: 's1' } }));
    expect(shape(store.getState().content)).toBe('s1:e1,e2 | s2:');
    expect(store.getState().status).toBe('saving');
    await settle();
    expect(server.batches).toHaveLength(1);
    expect(server.batches[0].expected).toBe(1);
    expect(store.getState().status).toBe('saved');
    expect(shape(server.server)).toBe(shape(store.getState().content));
  });

  it('keeps its content the same object while a save goes out and comes back', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    store.edit(op('update_entry', { entry_id: 'e1', description: 'Wow' }));
    const edited = store.getState().content;
    await settle();
    expect(store.getState().status).toBe('saved');
    // The editor lays out (and animates) only when what it shows changes.
    expect(store.getState().content).toBe(edited);
  });

  it('shows a range or crossfade edit at once, and keeps it through the save', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    store.edit(op('update_entry', { entry_id: 'e1', start_ms: 60_000, end_ms: 120_000 }));
    expect(store.getState().content.segments[0].entries[0]).toMatchObject({
      startMs: 60_000,
      endMs: 120_000,
    });
    store.edit(op('update_metadata', { crossfade_ms: 0 }));
    expect(store.getState().content.crossfadeMs).toBe(0);
    const edited = store.getState().content;
    await settle();
    expect(store.getState().content).toBe(edited);
  });

  it('tells onContent of each change to what it says, and only those', async () => {
    const server = fakeServer();
    const onContent = vi.fn();
    const store = createDraftStore(content, {
      transport: server.transport,
      newId: ids(),
      onContent,
    });
    store.edit(op('update_entry', { entry_id: 'e1', end_ms: 120_000 }));
    expect(onContent).toHaveBeenCalledTimes(1);
    expect(onContent.mock.calls[0][0].segments[0].entries[0].endMs).toBe(120_000);
    await settle(); // the save going out and coming back says nothing new
    expect(onContent).toHaveBeenCalledTimes(1);
    store.undo();
    expect(onContent).toHaveBeenCalledTimes(2);
  });

  it('sends a text edit at once, as its own undo step', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    store.edit(op('update_entry', { entry_id: 'e1', description: 'Wow' }));
    await settle();
    expect(server.batches.map((b) => b.ops.map((o) => o.payload))).toEqual([
      [{ entry_id: 'e1', description: 'Wow' }],
    ]);
    store.undo();
    expect(store.getState().content.segments[0].entries[0].description).toBeUndefined();
    expect(store.getState().canUndo).toBe(false);
  });

  it('replays its edits on top of someone else’s after a conflict', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    server.external(op('update_metadata', { name: 'Renamed elsewhere' }));
    store.edit(op('delete_entry', { entry_id: 'e1' }));
    await settle();
    expect(server.batches.map((b) => b.expected)).toEqual([1, 2]);
    expect(store.getState().status).toBe('saved');
    expect(store.getState().content.name).toBe('Renamed elsewhere');
    expect(shape(store.getState().content)).toBe('s2:e2');
  });

  it('drops an edit the server refuses, says why, and leaves nothing unsaved', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    server.failNext(new PlaylistWriteError('invalid', 'description cannot contain HTML.', 422));
    const refusedOp = op('delete_entry', { entry_id: 'e1' });
    store.edit(refusedOp);
    await settle();
    expect(shape(store.getState().content)).toBe(shape(content));
    expect(store.getState()).toMatchObject({ status: 'saved', canUndo: false });
    expect(store.getState().refused?.error.detail).toBe('description cannot contain HTML.');
    expect(store.getState().refused?.ops).toEqual([refusedOp]);
  });

  it('keeps edits through an outage and sends them, with the same ids, on retry', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    server.failNext(new PlaylistWriteError('unavailable'));
    store.edit(op('delete_entry', { entry_id: 'e1' }));
    await settle();
    expect(store.getState().status).toBe('error');
    expect(shape(store.getState().content)).toBe('s2:e2');
    store.retry();
    await settle();
    expect(store.getState().status).toBe('saved');
    expect(server.batches[1].ops[0].operation_id).toBe(server.batches[0].ops[0].operation_id);
    expect(shape(server.server)).toBe('s2:e2');
  });

  it('undoes through re-created ids', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    // Move e1 out of s1 (s1 goes with it), then delete it.
    store.edit(op('move_entry', { entry_id: 'e1', destination: { segment_id: 's2' } }));
    store.edit(op('delete_entry', { entry_id: 'e1' }));
    await settle();
    store.undo(); // e1 comes back, under a new id
    store.undo(); // and moves back into a segment of its own
    await settle();
    expect(store.getState().canUndo).toBe(false);
    expect(store.getState().content.segments.map((s) => s.entries.map((e) => e.trackId))).toEqual([
      ['t1'],
      ['t2'],
    ]);
    expect(shape(server.server)).toBe(shape(store.getState().content));
  });

  it('gives each edit to a field its own undo step', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    store.edit(op('update_metadata', { name: 'B' }));
    store.edit(op('update_metadata', { name: 'C' }));
    await settle();
    store.undo();
    expect(store.getState().content.name).toBe('B');
    store.undo();
    expect(store.getState().content.name).toBe('Mix');
  });

  it('keeps a refusal showing while the edits queued behind it still go', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    server.failNext(new PlaylistWriteError('invalid', 'Too long.', 422));
    store.edit(op('delete_entry', { entry_id: 'e1' })); // in flight, to be refused
    store.edit(op('update_segment', { segment_id: 's2', description: 'Later' }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(server.batches).toHaveLength(2);
    expect(store.getState()).toMatchObject({ status: 'saved' });
    expect(store.getState().refused?.error.detail).toBe('Too long.');
    // The next edit clears it.
    store.edit(op('update_segment', { segment_id: 's2', description: 'Again' }));
    expect(store.getState().refused).toBeUndefined();
  });

  it('says how saving ended, retrying what failed', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    server.failNext(new PlaylistWriteError('unavailable'));
    store.edit(op('update_metadata', { name: 'Renamed' }));
    await settle();
    expect(store.getState().status).toBe('error');
    server.failNext(new PlaylistWriteError('signed-out'));
    const first = store.settle();
    await settle();
    await expect(first).resolves.toMatchObject({ kind: 'failed' });
    const second = store.settle();
    await settle();
    await expect(second).resolves.toEqual({ kind: 'saved' });
    expect(server.server.name).toBe('Renamed');
  });

  it('saves what’s waiting when the editor closes, and says if it couldn’t', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    server.failNext(new PlaylistWriteError('unavailable'));
    server.failNext(new PlaylistWriteError('unavailable'));
    store.edit(op('update_metadata', { name: 'Renamed' }));
    const closed = store.settle();
    await settle();
    await expect(closed).resolves.toMatchObject({ kind: 'failed' });
  });

  it('sends one batch at a time; edits made meanwhile go next', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    store.edit(op('delete_entry', { entry_id: 'e1' })); // in flight
    store.edit(op('update_segment', { segment_id: 's2', description: 'Later' }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(server.batches.map((b) => b.ops.map((o) => o.operation_type))).toEqual([
      ['delete_entry'],
      ['update_segment'],
    ]);
    expect(server.batches[1].expected).toBe(2);
  });
});

describe('edit, with several operations', () => {
  beforeEach(() => vi.useFakeTimers());
  it('applies edits together and undoes them as one', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    // s2's text moves out to stand alone: a new segment with it, and s2 loses it.
    store.edit(
      op('insert_segment', { segment_id: 'sN', entries: [], description: 'Set two' }),
      op('update_segment', { segment_id: 's2', description: null })
    );
    await settle();
    expect(store.getState().content.segments.map((s) => s.description)).toEqual([
      undefined,
      undefined,
      'Set two',
    ]);
    store.undo();
    await settle();
    expect(store.getState().content.segments.map((s) => s.description)).toEqual([
      undefined,
      'Set two',
    ]);
    expect(store.getState().canUndo).toBe(false);
  });
});

describe('batches over the server’s limit', () => {
  const queued = (edits: number[]): Queued[] =>
    edits.flatMap((size, edit) =>
      Array.from({ length: size }, (_, i) => ({
        id: `op_${edit}_${i}`,
        op: op('delete_entry', { entry_id: `e${i}` }),
        edit,
      }))
    );

  it('sends whole edits together up to the limit', () => {
    expect(nextBatch(queued([300, 200, 1]))).toBe(MAX_BATCH_OPS);
    expect(nextBatch(queued([300, 201]))).toBe(300);
  });

  it('sends an edit over the limit by itself in pieces', () => {
    expect(nextBatch(queued([600, 5]))).toBe(MAX_BATCH_OPS);
    expect(nextBatch(queued([100, 5]).slice(0, 100))).toBe(100);
  });

  it('removes and restores more tracks than one batch holds', async () => {
    const big: PlaylistContent = {
      ...content,
      segments: [
        {
          id: 's1',
          entries: Array.from({ length: 600 }, (_, i) => ({ id: `e${i}`, trackId: `t${i}` })),
        },
      ],
    };
    const server = fakeServer(big);
    const store = createDraftStore(big, { transport: server.transport, newId: ids() });
    store.edit(...big.segments[0].entries.map((e) => op('delete_entry', { entry_id: e.id })));
    await vi.advanceTimersByTimeAsync(1000);
    expect(server.batches.map((b) => b.ops.length)).toEqual([500, 100]);
    expect(server.server.segments).toEqual([]);
    store.undo();
    await vi.advanceTimersByTimeAsync(1000);
    expect(server.batches.every((b) => b.ops.length <= MAX_BATCH_OPS)).toBe(true);
    expect(server.server.segments.flatMap((s) => s.entries.map((e) => e.trackId))).toEqual(
      big.segments[0].entries.map((e) => e.trackId)
    );
    expect(store.getState().status).not.toBe('error');
  });
});

describe('undo and timestamp links', () => {
  beforeEach(() => vi.useFakeTimers());
  it('points links at the entries an undo re-creates, in their own text and elsewhere', async () => {
    const linked: PlaylistContent = {
      ...content,
      description: 'Start with [the jam](#entry=e2&t=1:00).',
      segments: [
        content.segments[0],
        {
          id: 's2',
          description: 'See [here](#entry=e2&t=2:00).',
          entries: [{ id: 'e2', trackId: 't2' }],
        },
      ],
    };
    const server = fakeServer(linked);
    const store = createDraftStore(linked, { transport: server.transport, newId: ids() });
    store.edit(op('delete_segment', { segment_id: 's2' }));
    await settle();
    store.undo();
    await settle();
    const after = store.getState().content;
    const restored = after.segments[1];
    const newEntry = restored.entries[0].id;
    expect(newEntry).not.toBe('e2');
    expect(restored.description).toBe(`See [here](#entry=${newEntry}&t=2:00).`);
    expect(after.description).toBe(`Start with [the jam](#entry=${newEntry}&t=1:00).`);
    expect(shape(server.server)).toBe(shape(after));
    expect(server.server.description).toBe(after.description);
  });
});

describe('settle and refusals', () => {
  beforeEach(() => vi.useFakeTimers());
  it('reports a refusal of what was waiting', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    server.failNext(new PlaylistWriteError('invalid', 'Too long.', 422));
    store.edit(op('update_segment', { segment_id: 's2', description: 'x'.repeat(10) }));
    const saved = store.settle();
    await settle();
    await expect(saved).resolves.toMatchObject({ kind: 'refused' });
    expect(store.getState().status).toBe('saved');
    // An older refusal doesn't hold up the next save.
    store.edit(op('update_segment', { segment_id: 's2', description: 'Fine' }));
    const next = store.settle();
    await settle();
    await expect(next).resolves.toEqual({ kind: 'saved' });
  });
});

describe('batches and text', () => {
  beforeEach(() => vi.useFakeTimers());
  it('sends each text edit alone, so a refusal is only ever that edit', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    store.edit(op('move_entry', { entry_id: 'e2', destination: { segment_id: 's1' } })); // in flight
    // Queued behind it: two text edits and a move.
    store.edit(op('update_entry', { entry_id: 'e1', description: 'Fine' }));
    store.edit(op('update_segment', { segment_id: 's2', description: 'More' }));
    store.edit(op('update_metadata', { name: 'Renamed' }));
    await settle();
    expect(server.batches.map((b) => b.ops.map((o) => o.operation_type))).toEqual([
      ['move_entry'],
      ['update_entry'],
      ['update_segment'],
      ['update_metadata'],
    ]);
  });

  it('keeps every other edit when one text edit is refused', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    // Batches: the name, e1's note, s2's text (refused), the move.
    server.failNext(undefined as never);
    server.failNext(undefined as never);
    server.failNext(new PlaylistWriteError('invalid', 'Too long.', 422));
    store.edit(op('update_metadata', { name: 'Renamed' }));
    store.edit(op('update_entry', { entry_id: 'e1', description: 'Kept' }));
    const refusedOp = op('update_segment', { segment_id: 's2', description: 'Refused' });
    store.edit(refusedOp);
    store.edit(op('move_entry', { entry_id: 'e2', destination: { segment_id: 's1' } }));
    await settle();
    expect(store.getState().refused?.ops).toEqual([refusedOp]);
    expect(server.server.name).toBe('Renamed');
    expect(server.server.segments[0].entries.map((e) => [e.id, e.description])).toEqual([
      ['e1', 'Kept'],
      ['e2', undefined],
    ]);
    expect(server.server.segments.find((s) => s.id === 's2')?.description).toBe('Set two');
  });
});

describe('text whose block went elsewhere', () => {
  beforeEach(() => vi.useFakeTimers());
  it('hands it back when the server skips it, rather than reporting it saved', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    // Someone else deletes e1; then this tab saves a note on it (a conflict, then a replay).
    server.external(op('delete_entry', { entry_id: 'e1' }));
    const note = op('update_entry', { entry_id: 'e1', description: 'Lost?' });
    store.edit(note);
    const settled = store.settle();
    await settle();
    expect(server.batches.map((b) => b.expected)).toEqual([1, 2]);
    expect(store.getState().refused?.ops).toEqual([note]);
    await expect(settled).resolves.toMatchObject({ kind: 'refused' });
  });
});

describe('ways out of a failed save', () => {
  beforeEach(() => vi.useFakeTimers());
  it('sends an undo made after a failed save, like an edit', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    store.edit(op('update_metadata', { name: 'Renamed' }));
    await settle();
    server.failNext(new PlaylistWriteError('unavailable'));
    store.edit(op('delete_entry', { entry_id: 'e1' }));
    await settle();
    expect(store.getState().status).toBe('error');
    store.undo(); // the delete
    expect(store.getState().status).toBe('saving');
    await settle();
    expect(store.getState().status).toBe('saved');
    expect(shape(server.server)).toBe(shape(store.getState().content));
    expect(server.server.name).toBe('Renamed');
  });

  it.each([
    ['archived', new PlaylistWriteError('archived', undefined, 409)],
    ['not-found', new PlaylistWriteError('not-found', undefined, 404)],
  ] as const)('stops, with nothing to retry, once the playlist is %s', async (reason, error) => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    server.failNext(error);
    store.edit(op('delete_entry', { entry_id: 'e1' }));
    await settle();
    expect(store.getState()).toMatchObject({ status: 'gone', gone: reason, canUndo: false });
    // Still shown, but nothing more is taken or sent, and settling says why.
    expect(shape(store.getState().content)).toBe('s2:e2');
    expect(() => store.edit(op('update_metadata', { name: 'More' }))).toThrow();
    const settled = store.settle();
    await settle();
    await expect(settled).resolves.toEqual({ kind: 'gone', reason });
    expect(server.batches).toHaveLength(1);
  });

  it('stops when the playlist is gone by the time a conflict refetches it', async () => {
    const server = fakeServer();
    const store = createDraftStore(content, { transport: server.transport, newId: ids() });
    server.failNext(new PlaylistWriteError('conflict'));
    vi.mocked(server.transport.snapshot).mockRejectedValueOnce(
      new PlaylistWriteError('not-found', undefined, 404)
    );
    store.edit(op('delete_entry', { entry_id: 'e1' }));
    await settle();
    expect(store.getState()).toMatchObject({ status: 'gone', gone: 'not-found' });
  });
});
