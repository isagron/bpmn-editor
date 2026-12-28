import { describe, expect, it } from 'vitest';
import { validateConnection, validateDiagram } from '../validation';
import type { BpmnDiagram, BpmnNode } from '../types';

function node(id: string, type: BpmnNode['type']): BpmnNode {
  return {
    id,
    type,
    name: id,
    position: { x: 0, y: 0 },
    size: { width: 36, height: 36 },
    properties: {},
  };
}

const start = node('Start_1', 'startEvent');
const task = node('Task_1', 'serviceTask');
const task2 = node('Task_2', 'serviceTask');
const end = node('End_1', 'endEvent');
const decision = node('Decision_1', 'exclusiveGateway');

describe('validateConnection (creation-time rules)', () => {
  it('V1: rejects an incoming flow to a start event', () => {
    expect(validateConnection(task, start).valid).toBe(false);
  });

  it('V2: rejects a second outgoing flow from a start event', () => {
    const existing = [{ source: start.id, target: task.id }];
    const result = validateConnection(start, task2, existing);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('only one outgoing');
  });

  it('V2: allows the first outgoing flow from a start event', () => {
    expect(validateConnection(start, task, []).valid).toBe(true);
  });

  it('V3: rejects an outgoing flow from an end event', () => {
    expect(validateConnection(end, task).valid).toBe(false);
  });

  it('V4: rejects a third outgoing flow from a Decision', () => {
    const existing = [
      { source: decision.id, target: task.id },
      { source: decision.id, target: task2.id },
    ];
    const result = validateConnection(decision, node('Task_3', 'serviceTask'), existing);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('exactly two');
  });

  it('V4: allows the second outgoing flow from a Decision', () => {
    const existing = [{ source: decision.id, target: task.id }];
    expect(validateConnection(decision, task2, existing).valid).toBe(true);
  });

  it('rejects self-connections', () => {
    expect(validateConnection(task, task).valid).toBe(false);
  });
});

describe('validateDiagram', () => {
  function diagram(nodes: BpmnNode[], edges: BpmnDiagram['edges']): BpmnDiagram {
    return {
      process: { id: 'P', name: 'P', isExecutable: true },
      nodes,
      edges,
    };
  }

  it('returns no violations for a valid diagram', () => {
    const valid = diagram(
      [start, task, decision, task2, end],
      [
        { id: 'F1', source: start.id, target: task.id, name: '' },
        { id: 'F2', source: task.id, target: decision.id, name: '' },
        { id: 'F3', source: decision.id, target: task2.id, name: '' },
        { id: 'F4', source: decision.id, target: end.id, name: '' },
        { id: 'F5', source: task2.id, target: end.id, name: '' },
      ],
    );
    expect(validateDiagram(valid)).toEqual([]);
  });

  it('V1: flags a start event with an incoming flow', () => {
    const d = diagram(
      [start, task],
      [
        { id: 'F1', source: task.id, target: start.id, name: '' },
      ],
    );
    expect(validateDiagram(d).map((v) => v.ruleId)).toContain('V1');
  });

  it('V2: flags a start event with two outgoing flows', () => {
    const d = diagram(
      [start, task, task2],
      [
        { id: 'F1', source: start.id, target: task.id, name: '' },
        { id: 'F2', source: start.id, target: task2.id, name: '' },
      ],
    );
    expect(validateDiagram(d).map((v) => v.ruleId)).toContain('V2');
  });

  it('V3: flags an end event with an outgoing flow', () => {
    const d = diagram(
      [end, task],
      [{ id: 'F1', source: end.id, target: task.id, name: '' }],
    );
    expect(validateDiagram(d).map((v) => v.ruleId)).toContain('V3');
  });

  it('V4: flags a Decision that does not have exactly two outgoing flows', () => {
    const d = diagram(
      [decision, task],
      [{ id: 'F1', source: decision.id, target: task.id, name: '' }],
    );
    const violations = validateDiagram(d);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({ elementId: decision.id, ruleId: 'V4' });
  });

  it('V7: flags a Multi Router with outgoing flows and no default flow', () => {
    const router = node('Router_1', 'inclusiveGateway');
    const d = diagram(
      [router, task, task2],
      [
        { id: 'F1', source: router.id, target: task.id, name: '' },
        { id: 'F2', source: router.id, target: task2.id, name: '' },
      ],
    );
    const violations = validateDiagram(d);
    expect(violations.map((v) => v.ruleId)).toEqual(['V7']);
  });

  it('V7: flags a Multi Router with two default flows', () => {
    const router = node('Router_1', 'inclusiveGateway');
    const d = diagram(
      [router, task, task2],
      [
        { id: 'F1', source: router.id, target: task.id, name: '', isDefault: true },
        { id: 'F2', source: router.id, target: task2.id, name: '', isDefault: true },
      ],
    );
    expect(validateDiagram(d).map((v) => v.ruleId)).toEqual(['V7']);
  });

  it('V7: passes a Multi Router with exactly one default flow', () => {
    const router = node('Router_1', 'inclusiveGateway');
    const d = diagram(
      [router, task, task2],
      [
        { id: 'F1', source: router.id, target: task.id, name: '' },
        { id: 'F2', source: router.id, target: task2.id, name: '', isDefault: true },
      ],
    );
    expect(validateDiagram(d)).toEqual([]);
  });

  it('V7: does not apply to a Multi Router without outgoing flows', () => {
    const router = node('Router_1', 'inclusiveGateway');
    expect(validateDiagram(diagram([router], []))).toEqual([]);
  });

  it('V4 does not apply to the Multi Router', () => {
    const router = node('Router_1', 'inclusiveGateway');
    const d = diagram(
      [router, task, task2, end],
      [
        { id: 'F1', source: router.id, target: task.id, name: '', isDefault: true },
        { id: 'F2', source: router.id, target: task2.id, name: '' },
        { id: 'F3', source: router.id, target: end.id, name: '' },
      ],
    );
    expect(validateDiagram(d).map((v) => v.ruleId)).not.toContain('V4');
  });

  it('V5: flags duplicate element IDs', () => {
    const d = diagram([task, node('Task_1', 'serviceTask')], []);
    const violations = validateDiagram(d);
    expect(violations.map((v) => v.ruleId)).toContain('V5');
    expect(violations.find((v) => v.ruleId === 'V5')?.elementId).toBe('Task_1');
  });
});
