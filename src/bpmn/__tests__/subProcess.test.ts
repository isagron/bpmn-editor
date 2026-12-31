import { describe, expect, it } from 'vitest';
import { exportBpmnXml, importBpmnXml } from '../index';
import { validateDiagram } from '../../model';
import subProcessXml from '../__fixtures__/subProcess.bpmn?raw';

describe('inline sub-process as a nested BPMN container (Story 11)', () => {
  it('imports children with their parent and keeps their DI positions absolute (OQ-8)', async () => {
    const diagram = await importBpmnXml(subProcessXml);

    const frame = diagram.nodes.find((n) => n.id === 'ReviewFrame');
    expect(frame?.type).toBe('subProcess');
    expect(frame?.parentId).toBeUndefined();
    expect(frame?.size.width).toBeGreaterThanOrEqual(480);
    expect(frame?.size.height).toBeGreaterThanOrEqual(240);

    const children = diagram.nodes.filter((n) => n.parentId === 'ReviewFrame').map((n) => n.id);
    expect(children).toEqual(['ReviewStart', 'CheckDocs', 'ReviewEnd']);

    expect(diagram.nodes.find((n) => n.id === 'CheckDocs')?.position).toEqual({ x: 552, y: 250 });
    expect(diagram.nodes.find((n) => n.id === 'ClaimStart')?.parentId).toBeUndefined();

    expect(validateDiagram(diagram)).toEqual([]);
  });

  it('writes children inside bpmn:subProcess and keeps the frame expanded', async () => {
    const diagram = await importBpmnXml(subProcessXml);
    const exportedXml = await exportBpmnXml(diagram);

    const open = exportedXml.indexOf('<bpmn:subProcess');
    const close = exportedXml.indexOf('</bpmn:subProcess>');
    expect(open).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(open);

    const inside = exportedXml.slice(open, close);
    expect(inside).toContain('<bpmn:startEvent id="ReviewStart"');
    expect(inside).toContain('<bpmn:serviceTask id="CheckDocs"');
    expect(inside).toContain('<bpmn:sequenceFlow id="flow_inner_start"');
    // The outer sequence flows are defined at process level, outside the frame.
    // (The frame's own incoming and outgoing references may appear inside it.)
    expect(inside).not.toContain('<bpmn:sequenceFlow id="flow_outer_in"');
    expect(inside).not.toContain('<bpmn:endEvent id="ClaimEnd"');

    // Embedded, not event-triggered. BPMN defaults triggeredByEvent to false, so the attribute may be omitted.
    expect(exportedXml).not.toContain('triggeredByEvent="true"');
    expect(exportedXml).toContain('isExpanded="true"');
    // Child shapes keep their absolute diagram coordinates.
    expect(exportedXml).toContain('<dc:Bounds x="552" y="250" width="240" height="80"');
  });

  it('round-trips nesting, parent links and BPMNDI bounds', async () => {
    const importedFirst = await importBpmnXml(subProcessXml);
    const exportedXml = await exportBpmnXml(importedFirst);
    const importedSecond = await importBpmnXml(exportedXml);
    expect(importedSecond).toEqual(importedFirst);
  });
});
