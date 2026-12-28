import { describe, expect, it } from 'vitest';
import { BPE_NAMESPACE, exportBpmnXml, importBpmnXml } from '../index';
import { validateDiagram, type BpmnDiagram, type BpmnNodeType } from '../../model';

function diagram(hostRef?: string): BpmnDiagram {
  return {
    process: { id: 'Process_1', name: 'Billing', isExecutable: true },
    nodes: [
      {
        id: 'Start',
        type: 'startEvent',
        name: 'Start',
        position: { x: 0, y: 0 },
        size: { width: 36, height: 36 },
        properties: {},
      },
      {
        id: 'Charge',
        type: 'serviceTask',
        name: 'Charge card',
        position: { x: 120, y: 0 },
        size: { width: 240, height: 68 },
        properties: {},
        ...(hostRef ? { hostRef } : {}),
      },
      {
        id: 'End',
        type: 'endEvent',
        name: 'End',
        position: { x: 440, y: 0 },
        size: { width: 36, height: 36 },
        properties: {},
      },
    ],
    edges: [
      { id: 'Flow_1', source: 'Start', target: 'Charge', name: '' },
      { id: 'Flow_2', source: 'Charge', target: 'End', name: '' },
    ],
  };
}

describe('hostRef in BPMN XML', () => {
  it('writes bpe:hostRef with its namespace and reads it back', async () => {
    const xml = await exportBpmnXml(diagram('billing.chargeCard'));
    expect(xml).toContain(`xmlns:bpe="${BPE_NAMESPACE}"`);
    expect(xml).toContain('bpe:hostRef="billing.chargeCard"');

    const imported = await importBpmnXml(xml);
    expect(imported.nodes.find((n) => n.id === 'Charge')?.hostRef).toBe('billing.chargeCard');
    expect(imported.nodes.find((n) => n.id === 'Start')?.hostRef).toBeUndefined();
  });

  it('does not declare the namespace when no element has a host ref', async () => {
    const xml = await exportBpmnXml(diagram());
    expect(xml).not.toContain(BPE_NAMESPACE);
  });

  it('reads the host ref under whatever prefix the file uses for the namespace', async () => {
    const xml = (await exportBpmnXml(diagram('billing.chargeCard')))
      .replace('xmlns:bpe=', 'xmlns:acme=')
      .replace('bpe:hostRef=', 'acme:hostRef=');
    const imported = await importBpmnXml(xml);
    expect(imported.nodes.find((n) => n.id === 'Charge')?.hostRef).toBe('billing.chargeCard');
  });

  it('keeps an unknown host ref on import and reports it as V11', async () => {
    const imported = await importBpmnXml(await exportBpmnXml(diagram('legacy.oldTask')));
    expect(imported.nodes.find((n) => n.id === 'Charge')?.hostRef).toBe('legacy.oldTask');

    const knownHostRefs = new Map<string, BpmnNodeType>([['billing.chargeCard', 'serviceTask']]);
    expect(validateDiagram(imported, { knownHostRefs })).toEqual([
      expect.objectContaining({ ruleId: 'V11', elementId: 'Charge' }),
    ]);
  });

  it('reports V12 when the element type differs from its palette entry', () => {
    const knownHostRefs = new Map<string, BpmnNodeType>([['billing.chargeCard', 'userTask']]);
    expect(validateDiagram(diagram('billing.chargeCard'), { knownHostRefs })).toEqual([
      expect.objectContaining({ ruleId: 'V12', elementId: 'Charge' }),
    ]);
  });

  it('skips host ref rules when no palette is given', () => {
    expect(validateDiagram(diagram('anything'))).toEqual([]);
  });
});
