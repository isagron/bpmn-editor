import { describe, expect, it, vi } from 'vitest';
import { diffSnapshots, type ElementSnapshot } from '@/events';
import { checkElementStateCommand, NO_HOST_STATES, resolveElementStates, statesOf, withElementState, type ElementState } from '../elementStates';
import { followHostErrors, NO_HOST_ERRORS } from '../hostErrors';

const old = { id: 'old', label: 'Deprecated', icon: 'Archive' };
const beta = { id: 'beta', label: 'Beta', icon: 'Star' };
const catalog = resolveElementStates([old, beta]);
const el = (id: string): ElementSnapshot => ({
  id, type: 'startEvent', bpmnType: 'bpmn:StartEvent', hostRef: null, name: 'A',
  position: { x: 0, y: 0 }, size: { width: 40, height: 40 }, properties: {},
});
const snap = (...ids: string[]) => ({ elements: ids.map(el), connections: [] });

describe('element states', () => {
  it('skips invalid and repeated declarations', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const list = [old, { ...old, label: 'Again' }, { label: 'x', icon: 'Star' }, { id: 'a', label: ' ', icon: 'Star' },
      { id: 'b', label: 'B', icon: 'Nope' }, null, beta] as unknown as ElementState[];
    expect([...resolveElementStates(list).values()]).toEqual([old, beta]);
    expect(resolveElementStates({} as unknown as ElementState[]).size).toBe(0);
    expect(resolveElementStates().size).toBe(0);
    expect(warn).toHaveBeenCalledTimes(6);
    warn.mockRestore();
  });

  it('keeps valid colors and leaves out invalid ones', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const list = resolveElementStates([{ ...old, color: 'danger' }, { ...beta, color: '#f59e0b' }, { ...beta, id: 'c', color: 'red' }]);
    expect([...list.values()].map((s) => s.color)).toEqual(['danger', '#f59e0b', undefined]);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('checks commands', () => {
    expect(checkElementStateCommand('A', true, 'old', catalog)).toBeNull();
    expect(checkElementStateCommand('A', false, 'old', catalog)?.code).toBe('not_found');
    expect(checkElementStateCommand('A', true, 'nope', catalog)?.code).toBe('unknown_state');
    expect(checkElementStateCommand('A', true, undefined, catalog)?.code).toBe('unknown_state');
  });

  it('adds and removes states in declaration order', () => {
    let state = withElementState(NO_HOST_STATES, 'A', 'beta', true);
    state = withElementState(state, 'A', 'old', true);
    expect(statesOf('A', catalog, state)).toEqual([old, beta]);
    expect(withElementState(state, 'A', 'old', true)).toBe(state);
    state = withElementState(state, 'A', 'old', false);
    expect(withElementState(state, 'A', 'old', false)).toBe(state);
    expect(statesOf('A', catalog, state)).toEqual([beta]);
    expect(withElementState(state, 'A', 'beta', false).active.size).toBe(0);
  });

  it('follows id changes and returns on undo only', () => {
    const start = { ...NO_HOST_ERRORS, states: withElementState(NO_HOST_STATES, 'A', 'old', true) };
    const renamed = followHostErrors(start, diffSnapshots(snap('A'), snap('B'), 'edit', 't'));
    expect([...renamed.states!.active.keys()]).toEqual(['B']);
    const removed = followHostErrors(start, diffSnapshots(snap('A'), snap(), 'edit', 't'));
    expect(removed.states!.active.size).toBe(0);
    expect(followHostErrors(removed, diffSnapshots(snap(), snap('A'), 'undo', 't')).states!.active.has('A')).toBe(true);
    expect(followHostErrors(removed, diffSnapshots(snap(), snap('A'), 'edit', 't')).states!.active.has('A')).toBe(false);
  });
});
