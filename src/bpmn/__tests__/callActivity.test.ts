import { describe, expect, it } from 'vitest';
import { exportBpmnXml, importBpmnXml } from '../index';
import { validateDiagram } from '../../model';
import nestedWorkflowXml from '../__fixtures__/nestedWorkflow.bpmn?raw';

describe('Nested Workflow as bpmn:callActivity (Story 10)', () => {
  it('round-trips calledElement (AC10.1, AC10.2)', async () => {
    const importedFirst = await importBpmnXml(nestedWorkflowXml);

    const nested = importedFirst.nodes.find((n) => n.id === 'payInvoice');
    expect(nested?.type).toBe('callActivity');
    expect(nested?.properties).toEqual({ calledElement: 'invoicePaymentProcess' });
    expect(validateDiagram(importedFirst)).toEqual([]);

    const exportedXml = await exportBpmnXml(importedFirst);
    expect(exportedXml).toContain('<bpmn:callActivity');
    expect(exportedXml).toContain('calledElement="invoicePaymentProcess"');

    const importedSecond = await importBpmnXml(exportedXml);
    expect(importedSecond).toEqual(importedFirst);
  });

  it('exports no calledElement attribute while the field is still empty', async () => {
    const importedFirst = await importBpmnXml(nestedWorkflowXml);
    const cleared = {
      ...importedFirst,
      nodes: importedFirst.nodes.map((n) =>
        n.id === 'payInvoice' ? { ...n, properties: { calledElement: '  ' } } : n,
      ),
    };

    const exportedXml = await exportBpmnXml(cleared);
    expect(exportedXml).toContain('<bpmn:callActivity');
    expect(exportedXml).not.toContain('calledElement=');
  });
});
