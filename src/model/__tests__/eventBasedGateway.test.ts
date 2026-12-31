import { describe, expect, it } from 'vitest';
import { exportBpmnXml, importBpmnXml } from '../../bpmn';
import {
  canBeDefaultFlow,
  createNode,
  hasGatewayMode,
  validateDiagram,
  validateValidationConfig,
  type BpmnDiagram,
  type BpmnNodeType,
  type ValidationConfig,
} from '../index';

/** An event-based gateway `g` with one flow to each of the given types. */
function diagram(...targets: BpmnNodeType[]): BpmnDiagram {
  const node = (id: string, type: BpmnNodeType, x = 0) => createNode(type, { x, y: 0 }, new Set(), { id });
  return {
    process: { id: 'P', name: 'P', isExecutable: true },
    nodes: [node('g', 'eventBasedGateway'), ...targets.map((type, i) => node(`t${i}`, type, 300))],
    edges: targets.map((_, i) => ({ id: `f${i}`, source: 'g', target: `t${i}`, name: '' })),
  };
}

function check(d: BpmnDiagram, config?: ValidationConfig) {
  const result = validateValidationConfig(config);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return validateDiagram(d, { config: result.resolved }).map((v) => `${v.ruleId}:${v.elementId}`);
}

describe('event-based gateway', () => {
  it('round-trips as bpmn:eventBasedGateway with its flows', async () => {
    const xml = await exportBpmnXml(diagram('timerEvent', 'messageEvent'));
    expect(xml).toContain('<bpmn:eventBasedGateway id="g"');
    const back = await importBpmnXml(xml);
    expect(back.nodes.map((n) => n.type)).toEqual(['eventBasedGateway', 'timerEvent', 'messageEvent']);
    expect(back.edges.map((e) => [e.source, e.target])).toEqual([['g', 't0'], ['g', 't1']]);
  });

  it('has no mode and no default flow', () => {
    expect(hasGatewayMode('eventBasedGateway')).toBe(false);
    expect(canBeDefaultFlow('eventBasedGateway', null)).toBe(false);
  });

  it('accepts two or more catch events without conditions', () => {
    expect(check(diagram('timerEvent', 'messageEvent'))).toEqual([]);
    expect(check(diagram('timerEvent', 'scheduleEvent', 'messageEvent'))).toEqual([]);
  });

  it('needs at least two outgoing flows', () => {
    expect(check(diagram('timerEvent'))).toEqual(['V22:g']);
  });

  it('reports a flow to anything but a catch event', () => {
    expect(check(diagram('timerEvent', 'serviceTask'))).toEqual(['V24:g']);
  });

  it('lets the configuration change both defaults', () => {
    expect(check(diagram('timerEvent'), { types: { eventBasedGateway: { outgoing: { min: 1 } } } })).toEqual([]);
    expect(
      check(diagram('timerEvent', 'serviceTask'), {
        types: { eventBasedGateway: { outgoing: { allowedTypes: ['timerEvent', 'serviceTask'] } } },
      }),
    ).toEqual([]);
    expect(
      check(diagram('timerEvent', 'serviceTask'), {
        types: { eventBasedGateway: { outgoing: { max: 5, blockedTypes: ['messageEvent'] } } },
      }),
    ).toEqual(['V24:g']);
  });
});
