import { describe, expect, it } from 'vitest';
import { createEvent, diffSnapshots, toStructuralSnapshot } from '@/events';
import type { BpmnNodeType, ValidationViolation } from '@/model';
import { updateElement } from '../commands';
import { checkMessages, followHostErrors, hostViolations, NO_HOST_ERRORS, withElementErrors, withWorkflowErrors } from '../hostErrors';
import { diagramToFlow } from '../modelAdapter';
import { buildValidation, createChangeQueue, validationDelta, type ChangeNotification } from '../validationState';

const process = { id: 'P', name: 'P', isExecutable: true };
function snap(ids: string[], flows: [string, string][] = [], type: BpmnNodeType = 'serviceTask') {
  return {
    process,
    ...diagramToFlow({
      process,
      nodes: ids.map((id, i) => ({ id, type, name: id, position: { x: i * 100, y: 0 }, size: { width: 10, height: 10 }, properties: {} })),
      edges: flows.map(([source, target]) => ({ id: `${source}${target}`, source, target, name: '' })),
    }),
  };
}
const events = (a: ReturnType<typeof snap>, b: ReturnType<typeof snap>, tx = 't1') =>
  diffSnapshots(toStructuralSnapshot(a.nodes, a.edges), toStructuralSnapshot(b.nodes, b.edges), 'edit', tx);
const err = (elementId?: string, ruleId: ValidationViolation['ruleId'] = 'V21'): ValidationViolation => ({ elementId, ruleId, message: 'm' });

describe('validation state', () => {
  it('splits element and workflow errors', () => {
    const v = buildValidation([err('a', 'host'), err('flow'), err()], ['a', 'b']);
    expect(v.workflow.valid).toBe(false);
    expect(v.workflow.errors).toHaveLength(2);
    expect(v.elements.a).toEqual({ valid: false, errors: [{ ruleId: 'host', message: 'm', source: 'host' }] });
    expect(v.elements.b.valid).toBe(true);
    expect(buildValidation([err('a')], ['a']).workflow).toEqual({ valid: false, errors: [] });
  });

  it('includes referenced and changed elements', () => {
    const a = snap(['a', 'b', 'c', 'd'], [['a', 'b']]);
    const b = snap(['a', 'b', 'c', 'd']);
    const ids = ['a', 'b', 'c', 'd'];
    const delta = validationDelta(buildValidation([], ids), buildValidation([err('c')], ids), events(a, b), []);
    expect(delta.full).toBe(false);
    expect(Object.keys(delta.elements)).toEqual(['a', 'b', 'c']);
  });

  it('sends everything after a replacement', () => {
    const v = buildValidation([], ['a']);
    const e = createEvent('diagram.replaced', { process, elements: [], connections: [] }, 'new', 't');
    expect(validationDelta(v, v, [e], [])).toEqual(v);
  });

  it('groups by transaction and keeps order and each state', () => {
    const empty = buildValidation([], []);
    const one = buildValidation([err('a')], ['a']);
    const two = buildValidation([], ['a', 'b']);
    const q = createChangeQueue(() => empty);
    const got: ChangeNotification[] = [];
    q.subscribe((c) => got.push(c));
    q.push(events(snap([]), snap(['a']), 't1'), one);
    q.push(events(snap(['a']), snap(['a', 'b']), 't2'), two);
    q.push([createEvent('history.changed', { canUndo: true, canRedo: false }, 'edit', 't2')], null);
    q.push([], two, [], { transactionId: 't3', cause: 'host' });
    q.take()();
    expect(got.map((c) => [c.transactionId, c.events.length, c.validation.workflow.valid])).toEqual([
      ['t1', 1, false], ['t2', 2, true], ['t3', 0, true],
    ]);
  });

  it('stores workflow host errors', () => {
    expect(checkMessages([''])?.code).toBe('invalid_errors');
    const s = withWorkflowErrors(NO_HOST_ERRORS, ['x']);
    expect(withWorkflowErrors(s, ['x'])).toBe(s);
    const both = withElementErrors(s, 'a', ['y']);
    expect(hostViolations(both, ['a']).map((v) => v.message)).toEqual(['y', 'x']);
    expect(followHostErrors(both, events(snap(['a']), snap([]))).workflow).toEqual(['x']);
  });
});

describe('gateway mode editing', () => {
  it('updates the mode and resolves it in snapshots', () => {
    const s = snap(['g', 'a', 'b'], [['g', 'a'], ['g', 'b']], 'parallelGateway');
    const resolved = toStructuralSnapshot(s.nodes, s.edges).elements;
    expect(resolved.map((e) => e.gatewayMode)).toEqual(['fork', null, null]);
    const out = updateElement(s, 'g', { properties: { gatewayMode: 'join' } });
    if (!out.ok) throw new Error('failed');
    expect(toStructuralSnapshot(out.next.nodes, out.next.edges).elements[0].gatewayMode).toBe('join');
    expect(updateElement(s, 'g', { properties: { gatewayMode: 'x' } }).ok).toBe(false);
    expect(updateElement(snap(['t']), 't', { properties: { gatewayMode: 'fork' } }).ok).toBe(false);
  });
});
