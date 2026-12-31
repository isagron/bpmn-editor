import { describe, expect, it } from 'vitest';
import type { BpmnDiagram } from '../../model';
import { BPE_NAMESPACE, exportBpmnXml, importBpmnXml, type ExtensionNamespace } from '../index';

const diagram: BpmnDiagram = {
  process: { id: 'P', name: 'P', isExecutable: true },
  nodes: [
    { id: 'T', type: 'externalTask', name: 'T', position: { x: 0, y: 0 }, size: { width: 200, height: 60 }, properties: {}, hostRef: 'h' },
  ],
  edges: [],
};
const acme = { uri: 'https://example.com/bpmn?a=1', prefix: 'acme' };
const kept = { type: 'externalTask', hostRef: 'h' };

describe('extension namespace', () => {
  it('writes and reads a custom namespace', async () => {
    const xml = await exportBpmnXml(diagram, acme);
    expect(xml).toContain('xmlns:acme="https://example.com/bpmn?a=1"');
    expect(xml).toContain('acme:hostRef="h"');
    expect(xml).toContain('acme:taskType="external"');
    expect(xml).not.toContain(BPE_NAMESPACE);
    expect((await importBpmnXml(xml, { uri: acme.uri })).nodes[0]).toMatchObject(kept);
    expect((await importBpmnXml(xml)).nodes[0].hostRef).toBeUndefined();
  });

  it('defaults the prefix to bpe', async () => {
    const xml = await exportBpmnXml(diagram, { uri: 'urn:acme:bpmn' });
    expect(xml).toContain('xmlns:bpe="urn:acme:bpmn"');
    expect((await importBpmnXml(xml, { uri: 'urn:acme:bpmn' })).nodes[0]).toMatchObject(kept);
  });

  it('still reads the default namespace and prefers the custom one', async () => {
    const old = await exportBpmnXml(diagram);
    expect((await importBpmnXml(old, acme)).nodes[0]).toMatchObject(kept);
    const both = old
      .replace('xmlns:bpe=', 'xmlns:acme="urn:acme" xmlns:bpe=')
      .replace('bpe:hostRef=', 'acme:hostRef="new" bpe:hostRef=');
    expect((await importBpmnXml(both, { uri: 'urn:acme' })).nodes[0]).toMatchObject({ type: 'externalTask', hostRef: 'new' });
  });

  it('rejects invalid configurations', async () => {
    const bad = ['urn:x', {}, { uri: 'acme' }, { uri: 'urn:a b' }, { uri: 'urn:a&b' }, { uri: 'http://www.omg.org/spec/BPMN/20100524/MODEL' },
      { uri: 'urn:a', prefix: '1a' }, { uri: 'urn:a', prefix: 'bpmn' }, { uri: 'urn:a', prefix: 'xmlfoo' }, { uri: 'urn:a', url: 'x' }];
    for (const config of bad as ExtensionNamespace[]) {
      await expect(exportBpmnXml(diagram, config)).rejects.toThrow('Invalid extension namespace');
      await expect(importBpmnXml('<x/>', config)).rejects.toThrow('Invalid extension namespace');
    }
  });
});
