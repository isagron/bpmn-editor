import { describe, expect, it } from 'vitest';
import { diffSnapshots, type ElementSnapshot } from '@/events';
import { checkHostErrors, followHostErrors, hostViolations, NO_HOST_ERRORS, withElementErrors } from '../hostErrors';

const el = (id: string): ElementSnapshot => ({
  id, type: 'serviceTask', bpmnType: 'bpmn:ServiceTask', hostRef: null, name: 'A',
  position: { x: 0, y: 0 }, size: { width: 100, height: 60 }, properties: {},
});
const snap = (...ids: string[]) => ({ elements: ids.map(el), connections: [] });
const marked = withElementErrors(NO_HOST_ERRORS, 'A', ['Amount is required.']);

describe('host errors', () => {
  it('checks the element and the messages', () => {
    const ids = new Set(['A']);
    expect(checkHostErrors('A', ['x'], ids)).toBeNull();
    expect(checkHostErrors('A', [], ids)).toBeNull();
    expect(checkHostErrors('B', ['x'], ids)?.code).toBe('not_found');
    expect(checkHostErrors('A', 'x', ids)?.code).toBe('invalid_errors');
    expect(checkHostErrors('A', [' '], ids)?.code).toBe('invalid_errors');
  });

  it('replaces and clears errors', () => {
    expect(withElementErrors(marked, 'A', ['Amount is required.'])).toBe(marked);
    const next = withElementErrors(marked, 'A', ['One', 'Two']);
    expect(hostViolations(next, ['A', 'B'])).toEqual([
      { elementId: 'A', ruleId: 'host', message: 'One' },
      { elementId: 'A', ruleId: 'host', message: 'Two' },
    ]);
    expect(withElementErrors(next, 'A', []).active.size).toBe(0);
  });

  it('follows id changes', () => {
    const next = followHostErrors(marked, diffSnapshots(snap('A'), snap('B')));
    expect([...next.active.keys()]).toEqual(['B']);
  });

  it('restores removed errors only through history', () => {
    const gone = followHostErrors(marked, diffSnapshots(snap('A'), snap()));
    expect(gone.active.size).toBe(0);
    expect(followHostErrors(gone, diffSnapshots(snap(), snap('A'), 'undo')).active.get('A')).toEqual(['Amount is required.']);
    expect(followHostErrors(gone, diffSnapshots(snap(), snap('A'), 'edit')).active.size).toBe(0);
  });
});
