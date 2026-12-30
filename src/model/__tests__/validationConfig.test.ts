import { describe, expect, it } from 'vitest';
import {
  inferGatewayMode,
  validateDiagram,
  validateValidationConfig,
  type BpmnDiagram,
  type BpmnEdge,
  type BpmnNode,
  type BpmnNodeType,
  type ValidationConfig,
} from '../index';

const n = (id: string, type: BpmnNodeType = 'serviceTask', extra: Partial<BpmnNode> = {}): BpmnNode => ({
  id, type, name: id, position: { x: 0, y: 0 }, size: { width: 10, height: 10 }, properties: {}, ...extra,
});
const f = (source: string, target: string, extra: Partial<BpmnEdge> = {}): BpmnEdge => ({
  id: `${source}_${target}`, source, target, name: '', ...extra,
});
const d = (nodes: BpmnNode[], edges: BpmnEdge[] = [], name = 'P'): BpmnDiagram => ({
  process: { id: 'P', name, isExecutable: true }, nodes, edges,
});
function check(diagram: BpmnDiagram, config?: ValidationConfig) {
  const result = validateValidationConfig(config);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return validateDiagram(diagram, { config: result.resolved }).map((v) => `${v.ruleId}:${v.elementId ?? '-'}`);
}
function errorPaths(config: unknown) {
  const result = validateValidationConfig(config);
  return result.ok ? [] : result.errors.map((e) => e.path);
}
const gw = (id: string, mode: 'fork' | 'join', type: BpmnNodeType = 'parallelGateway') =>
  n(id, type, { properties: { gatewayMode: mode } });

describe('validateValidationConfig', () => {
  it('accepts empty input and JSON strings', () => {
    expect(validateValidationConfig(null).ok).toBe(true);
    expect(validateValidationConfig('{"workflow":{"allowLoops":false}}').ok).toBe(true);
    expect(errorPaths('{')).toEqual(['']);
  });

  it('reports every problem with its path', () => {
    expect(errorPaths({
      other: 1,
      types: {
        nope: {},
        userTask: { incoming: { min: -1 }, outgoing: { min: 3, max: 2 }, nameRequired: 'yes' },
        serviceTask: { incoming: { allowedTypes: ['x'] } },
        parallelGateway: { incoming: {} },
      },
      workflow: { count: { endEvent: { scope: 'x' } } },
    }).sort()).toEqual([
      'other', 'types.nope', 'types.parallelGateway.incoming', 'types.serviceTask.incoming.allowedTypes[0]',
      'types.userTask.incoming.min', 'types.userTask.nameRequired', 'types.userTask.outgoing',
      'workflow.count.endEvent.scope',
    ]);
  });

  it('protects built-in limits', () => {
    expect(errorPaths({ types: { startEvent: { incoming: { max: 1 } } } })).toEqual(['types.startEvent.incoming.max']);
    expect(errorPaths({ types: { parallelGateway: { fork: { outgoing: { min: 1 } } } } })).toEqual(['types.parallelGateway.fork.outgoing.min']);
    expect(errorPaths({ types: { parallelGateway: { fork: { outgoing: { min: 3 } } } } })).toEqual([]);
    expect(errorPaths({ workflow: { subProcessCount: { startEvent: { max: null } } } })).toEqual(['workflow.subProcessCount.startEvent.max']);
    expect(errorPaths({ types: { exclusiveGateway: { outgoing: { max: 1 } } } })).toEqual(['types.exclusiveGateway.outgoing']);
  });
});

describe('built-in rules', () => {
  it('infers gateway modes', () => {
    expect(inferGatewayMode(1, 2)).toBe('fork');
    expect(inferGatewayMode(2, 1)).toBe('join');
    expect(inferGatewayMode(3, 2)).toBe('join');
    expect(inferGatewayMode(2, 3)).toBe('fork');
    expect(inferGatewayMode(2, 2)).toBe('fork');
    expect(inferGatewayMode(1, 1)).toBeNull();
  });

  it('checks exclusive gateways', () => {
    expect(check(d([n('g', 'exclusiveGateway'), n('a'), n('b')], [f('g', 'a'), f('g', 'b', { conditionExpression: 'x' })])))
      .toEqual(['V13:g', 'V14:g']);
  });

  it('checks fork and join modes', () => {
    expect(check(d([gw('g', 'fork'), n('a')], [f('g', 'a')]))).toEqual(['V15:g']);
    expect(check(d([gw('g', 'join'), n('a'), n('b')], [f('a', 'g'), f('g', 'b')]))).toEqual(['V16:g']);
    expect(check(d([gw('g', 'join'), n('a'), n('b')], [f('a', 'g'), f('b', 'g')]))).toEqual(['V17:g']);
    expect(check(d([gw('g', 'fork', 'inclusiveGateway')]))).toEqual(['V15:g', 'V7:g']);
    expect(check(d([gw('g', 'join', 'inclusiveGateway'), n('a'), n('b'), n('c')], [f('a', 'g'), f('b', 'g'), f('g', 'c')]))).toEqual([]);
  });

  it('reports imported self and cross-boundary flows', () => {
    const frame = [n('s', 'subProcess'), n('ss', 'startEvent', { parentId: 's' }), n('se', 'endEvent', { parentId: 's' })];
    expect(check(d([n('a'), ...frame], [f('a', 'a'), f('a', 'se')]))).toEqual(['V19:a', 'V20:a']);
  });
});

describe('configured rules', () => {
  const chain = d([n('s', 'startEvent'), n('a'), n('e', 'endEvent')], [f('s', 'a'), f('a', 'e')]);

  it('limits flows', () => {
    expect(check(chain, { types: { serviceTask: { incoming: { min: 2 }, outgoing: { max: 0 } } } })).toEqual(['V21:a', 'V22:a']);
    expect(check(d([n('s', 'startEvent'), n('a'), n('b')], [f('s', 'a'), f('s', 'b')]), { types: { startEvent: { outgoing: { max: null } } } })).toEqual([]);
    expect(check(d([gw('g', 'fork'), n('a'), n('b')], [f('g', 'a'), f('g', 'b')]), { types: { parallelGateway: { fork: { incoming: { min: 1 } } } } })).toEqual(['V21:g']);
  });

  it('requires names', () => {
    const unnamed = d([n('a', 'serviceTask', { name: ' ' })], [], '');
    expect(check(unnamed, { types: { serviceTask: { nameRequired: true } }, workflow: { nameRequired: true } })).toEqual(['V23:a', 'V31:-']);
  });

  it('restricts connections', () => {
    expect(check(chain, { types: { serviceTask: { outgoing: { allowedTypes: ['userTask'] } } } })).toEqual(['V24:a']);
    expect(check(chain, { types: {
      startEvent: { outgoing: { blockedTypes: ['serviceTask'] } },
      serviceTask: { incoming: { allowedTypes: ['startEvent'], blockedTypes: ['startEvent'] } },
    } })).toEqual(['V24:s', 'V24:a']);
  });

  it('counts elements', () => {
    const nested = d([n('s', 'startEvent'), n('sub', 'subProcess'), n('ss', 'startEvent', { parentId: 'sub' }), n('se', 'endEvent', { parentId: 'sub' })]);
    expect(check(nested, { workflow: { count: { startEvent: { min: 1, max: 1 } } } })).toEqual([]);
    expect(check(nested, { workflow: { count: { startEvent: { max: 1, scope: 'all' } } } })).toEqual(['V25:-']);
    expect(check(nested, { workflow: { subProcessCount: { endEvent: { min: 2 } }, maxElements: 3 } })).toEqual(['V26:sub', 'V27:-']);
  });

  it('checks reachability per level and loops', () => {
    const g = d(
      [n('s', 'startEvent'), n('a'), n('b'), n('e', 'endEvent'), n('x'), n('sub', 'subProcess'),
        n('ss', 'startEvent', { parentId: 'sub' }), n('se', 'endEvent', { parentId: 'sub' })],
      [f('s', 'a'), f('a', 'b'), f('b', 'a'), f('b', 'e'), f('a', 'sub'), f('sub', 'e'), f('ss', 'se')],
    );
    expect(check(g, { workflow: { reachableFromStart: true, reachesEnd: true, allowLoops: false } }))
      .toEqual(['V30:a', 'V30:b', 'V28:x', 'V29:x']);
  });
});
