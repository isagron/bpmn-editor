import { describe, expect, it } from 'vitest';
import {
  amendHistory,
  cloneHostEntry,
  createHistory,
  hostRedoStates,
  hostUndoStates,
  MAX_HISTORY,
  pushHistory,
  redoHistory,
  replaceHistory,
  undoHistory,
  type HostEntryRecord,
} from '../historyModel';

const retries = (before: number, after: number): HostEntryRecord => ({
  elementId: 'Charge',
  label: 'Change retries',
  before: { retries: before },
  after: { retries: after },
});

describe('history model', () => {
  it('undoes and redoes diagram states', () => {
    let h = createHistory('a');
    h = pushHistory(h, 'b');
    h = pushHistory(h, 'c');

    const undone = undoHistory(h)!;
    expect(undone.step).toEqual({ before: 'c', after: 'b', hostEntries: [] });
    const redone = redoHistory(undone.history)!;
    expect(redone.step).toEqual({ before: 'b', after: 'c', hostEntries: [] });
    expect(redone.history.present.state).toBe('c');
  });

  it('returns null when there is nothing to undo or redo', () => {
    const h = createHistory('a');
    expect(undoHistory(h)).toBeNull();
    expect(redoHistory(h)).toBeNull();
  });

  it('a push clears the redo future', () => {
    let h = pushHistory(createHistory('a'), 'b');
    h = undoHistory(h)!.history;
    h = pushHistory(h, 'x');
    expect(h.future).toEqual([]);
  });

  it('a baseline is kept as the undo target when the present already changed in place', () => {
    let h = createHistory('start');
    // A drag updates the present without an undo step, then commits against the baseline.
    h = replaceHistory(h, 'dragging');
    h = pushHistory(h, 'dropped', { baseline: 'start' });
    expect(undoHistory(h)!.step).toEqual({ before: 'dropped', after: 'start', hostEntries: [] });
  });

  it('host changes undo with before values (newest first) and redo with after values (oldest first)', () => {
    let h = createHistory('a');
    h = pushHistory(h, 'a', { hostEntries: [retries(3, 4)] });
    h = amendHistory(h, 'b', [retries(4, 5)]);

    const undone = undoHistory(h)!;
    expect(undone.step.before).toBe('b');
    expect(undone.step.after).toBe('a');
    expect(hostUndoStates(undone.step.hostEntries).map((e) => e.state)).toEqual([
      { retries: 4 },
      { retries: 3 },
    ]);

    const redone = redoHistory(undone.history)!;
    expect(hostRedoStates(redone.step.hostEntries).map((e) => e.state)).toEqual([
      { retries: 4 },
      { retries: 5 },
    ]);
  });

  it('keeps at most MAX_HISTORY entries, host entries included', () => {
    let h = createHistory(0);
    for (let i = 1; i <= MAX_HISTORY + 10; i += 1) {
      h = pushHistory(h, i, i % 2 === 0 ? { hostEntries: [retries(i, i + 1)] } : {});
    }
    expect(h.past.length + 1).toBe(MAX_HISTORY);
  });

  it('cloneHostEntry copies the data and rejects what cannot be cloned', () => {
    const data = { retries: 3 };
    const clone = cloneHostEntry({ label: 'x', before: data, after: data })!;
    data.retries = 99;
    expect(clone.before).toEqual({ retries: 3 });
    expect(cloneHostEntry({ label: 'x', before: () => 1, after: null })).toBeNull();
  });

  it('host states are copies, so the host cannot change history through them', () => {
    const h = pushHistory(createHistory('a'), 'a', { hostEntries: [retries(1, 2)] });
    const [entry] = hostUndoStates(h.present.hostEntries);
    (entry.state as { retries: number }).retries = 42;
    expect(hostUndoStates(h.present.hostEntries)[0].state).toEqual({ retries: 1 });
  });
});
