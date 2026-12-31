import { describe, expect, it } from 'vitest';
import { createEvent, diffSnapshots, type ConnectionSnapshot, type ElementSnapshot } from '@/events';
import {
  checkCanvasMode,
  checkConnectionOnPath,
  checkElementExecution,
  EMPTY_EXECUTION_STORE,
  followExecutionStore,
  overlayFromStore,
  parseExecutionOverlay,
  parseWorkflowExecution,
  shownIteration,
  shownRetry,
  storeFromOverlay,
  withConnectionOnPath,
  withElementExecution,
  withWorkflowExecution,
} from '../executionOverlay';

const el = (id: string): ElementSnapshot => ({
  id, type: 'serviceTask', bpmnType: 'bpmn:ServiceTask', hostRef: null, name: 'A',
  position: { x: 0, y: 0 }, size: { width: 100, height: 60 }, properties: {},
});
const flow = (id: string, source: string, target: string): ConnectionSnapshot => ({
  id, name: '', source, target,
});
const snap = (ids: string[], connections: ConnectionSnapshot[] = []) => ({
  elements: ids.map(el),
  connections,
});

describe('execution overlay', () => {
  it('accepts the two canvas modes and rejects anything else', () => {
    expect(checkCanvasMode('editor')).toBeNull();
    expect(checkCanvasMode('execution')).toBeNull();
    expect(checkCanvasMode('testing')?.code).toBe('invalid_execution');
  });

  it('validates workflow state and label', () => {
    expect(parseWorkflowExecution(null)).toEqual({ ok: true, value: null });
    expect(parseWorkflowExecution({ state: 'paused' })).toEqual({ ok: true, value: { state: 'paused' } });
    expect(parseWorkflowExecution({ state: 'paused', label: 'Waiting for user' })).toEqual({
      ok: true,
      value: { state: 'paused', label: 'Waiting for user' },
    });
    expect(parseWorkflowExecution({ state: 'running' }).ok).toBe(false);
    expect(parseWorkflowExecution({ state: 'paused', label: '  ' }).ok).toBe(false);
  });

  it('validates element overlay values and unknown ids', () => {
    expect(checkElementExecution('A', false, { state: 'completed' }).ok).toBe(false);
    expect(checkElementExecution('A', true, { state: 'waiting', retry: 1 })).toEqual({
      ok: true,
      value: { state: 'waiting', retry: 1 },
    });
    expect(checkElementExecution('A', true, { state: 'terminated' }).ok).toBe(false);
    expect(checkElementExecution('A', true, { iteration: 1.5 }).ok).toBe(false);
    expect(checkElementExecution('A', true, { retry: -1 }).ok).toBe(false);
    expect(checkElementExecution('A', true, {})).toEqual({ ok: true, value: null });
  });

  it('shows iteration from 2 and retry from 1', () => {
    expect(shownIteration(undefined)).toBeNull();
    expect(shownIteration({ iteration: 0 })).toBeNull();
    expect(shownIteration({ iteration: 1 })).toBeNull();
    expect(shownIteration({ iteration: 3 })).toBe(3);
    expect(shownRetry(undefined)).toBeNull();
    expect(shownRetry({ retry: 0 })).toBeNull();
    expect(shownRetry({ retry: 1 })).toBe(1);
  });

  it('replaces one fact without changing the rest', () => {
    let store = withWorkflowExecution(EMPTY_EXECUTION_STORE, { state: 'inProgress' });
    store = withElementExecution(store, 'A', { state: 'inProgress', retry: 1 });
    store = withConnectionOnPath(store, 'Flow_1', true);
    store = withElementExecution(store, 'A', { state: 'completed', retry: 1, iteration: 2 });
    expect(overlayFromStore(store)).toEqual({
      workflow: { state: 'inProgress' },
      elements: { A: { state: 'completed', retry: 1, iteration: 2 } },
      path: ['Flow_1'],
    });
  });

  it('rejects a bulk overlay that names a missing element or flow', () => {
    const ids = new Set(['A']);
    const flows = new Set(['Flow_1']);
    expect(parseExecutionOverlay({ workflow: { state: 'failed' }, elements: { B: { state: 'failed' } }, path: [] }, ids, flows).ok).toBe(false);
    expect(parseExecutionOverlay({ path: ['Flow_9'] }, ids, flows).ok).toBe(false);
    expect(checkConnectionOnPath('Flow_9', false, true)?.code).toBe('not_found');
    expect(checkConnectionOnPath('Flow_1', true, 'yes')?.code).toBe('invalid_execution');
  });

  it('follows element and flow ids, hides removals, and restores them on undo', () => {
    let store = storeFromOverlay({
      workflow: { state: 'inProgress' },
      elements: { A: { state: 'inProgress' } },
      path: ['Flow_1'],
    });
    store = followExecutionStore(store, diffSnapshots(snap(['A'], [flow('Flow_1', 'A', 'A')]), snap(['B'], [flow('Begin', 'B', 'B')]), 'edit', 't'));
    expect(overlayFromStore(store).elements.B).toEqual({ state: 'inProgress' });
    expect(overlayFromStore(store).path).toEqual(['Begin']);

    const removed = followExecutionStore(store, diffSnapshots(snap(['B'], [flow('Begin', 'B', 'B')]), snap([]), 'edit', 't'));
    expect(overlayFromStore(removed)).toEqual({ workflow: { state: 'inProgress' }, elements: {}, path: [] });
    const restored = followExecutionStore(removed, diffSnapshots(snap([]), snap(['B'], [flow('Begin', 'B', 'B')]), 'undo', 't'));
    expect(overlayFromStore(restored).elements.B).toEqual({ state: 'inProgress' });
    expect(overlayFromStore(restored).path).toEqual(['Begin']);
  });

  it('clears the overlay when the diagram is replaced', () => {
    const store = storeFromOverlay({
      workflow: { state: 'completed' },
      elements: { A: { state: 'completed' } },
      path: ['Flow_1'],
    });
    const cleared = followExecutionStore(store, [
      createEvent('diagram.replaced', { process: { id: 'P', name: '', isExecutable: true }, elements: [], connections: [] }, 'import', 't'),
    ]);
    expect(overlayFromStore(cleared)).toEqual({ workflow: null, elements: {}, path: [] });
  });
});
