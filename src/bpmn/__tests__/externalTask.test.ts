import { describe, expect, it } from 'vitest';
import { BPE_NAMESPACE, exportBpmnXml, getConverterByBpmnType, importBpmnXml } from '../index';
import { createEmptyDiagram, createNode } from '../../model';

describe('External Task', () => {
  it('round-trips as a marked bpmn:serviceTask', async () => {
    const diagram = createEmptyDiagram();
    diagram.nodes.push(createNode('externalTask', { x: 300, y: 200 }, new Set(), { name: 'Fetch' }));
    diagram.nodes.push(createNode('serviceTask', { x: 600, y: 200 }, new Set(), { name: 'Plain' }));

    const xml = await exportBpmnXml(diagram);
    expect(xml).toContain(`xmlns:bpe="${BPE_NAMESPACE}"`);
    expect(xml).toMatch(/<bpmn:serviceTask[^>]*bpe:taskType="external"/);

    const types = async (text: string) => (await importBpmnXml(text)).nodes.map((n) => n.type);
    expect(await types(xml)).toEqual(['startEvent', 'externalTask', 'serviceTask']);
    expect(await types(xml.replace('xmlns:bpe', 'xmlns:x').replace('bpe:', 'x:'))).toContain('externalTask');
  });

  it('is chosen by taskDefinition', () => {
    expect(getConverterByBpmnType('bpmn:ServiceTask')?.nodeType).toBe('serviceTask');
    expect(getConverterByBpmnType('bpmn:ServiceTask', undefined, 'external')?.nodeType).toBe('externalTask');
    expect(getConverterByBpmnType('bpmn:UserTask', undefined, 'external')).toBeUndefined();
  });
});
