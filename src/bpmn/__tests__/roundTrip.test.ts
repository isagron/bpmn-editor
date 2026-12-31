import { describe, expect, it } from 'vitest';
import { exportBpmnXml, importBpmnXml } from '../index';
import { validateConnection, validateDiagram } from '../../model';
import orderApprovalXml from '../__fixtures__/orderApproval.bpmn?raw';
import parallelFulfillmentXml from '../__fixtures__/parallelFulfillment.bpmn?raw';
import multiRouterXml from '../__fixtures__/multiRouter.bpmn?raw';

describe('BPMN 2.0 XML <-> Model conversion', () => {
  it('round-trips multiRouter fixture with an inclusive gateway and its default flow', async () => {
    const importedFirst = await importBpmnXml(multiRouterXml);

    const router = importedFirst.nodes.find((n) => n.id === 'routeRequest');
    expect(router?.type).toBe('inclusiveGateway');
    expect(importedFirst.nodes).toHaveLength(5);
    expect(importedFirst.edges).toHaveLength(5);

    const defaultFlow = importedFirst.edges.find((e) => e.id === 'flow_standard');
    expect(defaultFlow?.isDefault).toBe(true);
    expect(importedFirst.edges.find((e) => e.id === 'flow_express')?.conditionExpression).toBe(
      "${priority == 'express'}",
    );
    expect(validateDiagram(importedFirst)).toEqual([]);

    const exportedXml = await exportBpmnXml(importedFirst);
    expect(exportedXml).toContain('<bpmn:inclusiveGateway');
    expect(exportedXml).toContain('default="flow_standard"');

    const importedSecond = await importBpmnXml(exportedXml);
    expect(importedSecond).toEqual(importedFirst);
  });

  it('round-trips orderApproval fixture without losing elements, conditions, or BPMNDI positions', async () => {
    const importedFirst = await importBpmnXml(orderApprovalXml);
    expect(importedFirst.process).toEqual({
      id: 'orderApprovalProcess',
      name: 'Order Approval Process',
      isExecutable: true,
      targetNamespace: 'http://bpmn.io/schema/bpmn',
    });
    expect(importedFirst.nodes).toHaveLength(6);
    expect(importedFirst.edges).toHaveLength(6);

    const highValueFlow = importedFirst.edges.find((e) => e.id === 'flow_high_value');
    expect(highValueFlow?.conditionExpression).toBe('${amount > 1000}');
    expect(highValueFlow?.isDefault).toBeUndefined();

    const defaultFlow = importedFirst.edges.find((e) => e.id === 'flow_auto_approve');
    expect(defaultFlow?.isDefault).toBe(true);

    // Export and import again
    const exportedXml = await exportBpmnXml(importedFirst);
    expect(exportedXml).toContain('default="flow_auto_approve"');
    expect(exportedXml).toContain('conditionExpression');

    const importedSecond = await importBpmnXml(exportedXml);
    expect(importedSecond).toEqual(importedFirst);
  });

  it('round-trips parallelFulfillment fixture with parallel gateways and waypoints', async () => {
    const importedFirst = await importBpmnXml(parallelFulfillmentXml);
    expect(importedFirst.nodes.filter((n) => n.type === 'parallelGateway')).toHaveLength(2);
    expect(importedFirst.edges).toHaveLength(6);

    const exportedXml = await exportBpmnXml(importedFirst);
    const importedSecond = await importBpmnXml(exportedXml);

    expect(importedSecond).toEqual(importedFirst);
  });

  it('round-trips a user task as bpmn:userTask with its name and BPMNDI shape (AC1.4, AC1.5)', async () => {
    const diagram = {
      process: { id: 'inputProcess', name: 'Inputs', isExecutable: true },
      nodes: [
        {
          id: 'StartEvent_1',
          type: 'startEvent' as const,
          name: '',
          position: { x: 100, y: 120 },
          size: { width: 36, height: 36 },
          properties: {},
        },
        {
          id: 'UserTask_1',
          type: 'userTask' as const,
          name: 'Approve Request',
          position: { x: 220, y: 90 },
          size: { width: 240, height: 64 },
          properties: {},
        },
      ],
      edges: [{ id: 'Flow_1', source: 'StartEvent_1', target: 'UserTask_1', name: '' }],
    };

    const xml = await exportBpmnXml(diagram);
    expect(xml).toContain('<bpmn:userTask id="UserTask_1" name="Approve Request"');
    expect(xml).toContain('<bpmndi:BPMNShape id="UserTask_1_di" bpmnElement="UserTask_1">');

    const reimported = await importBpmnXml(xml);
    expect(reimported.nodes.find((n) => n.id === 'UserTask_1')).toMatchObject({
      type: 'userTask',
      name: 'Approve Request',
    });
    expect(validateDiagram(reimported)).toEqual([]);
  });

  it('generates valid BPMNDI waypoints when exporting a model without explicit waypoints', async () => {
    const diagram = {
      process: {
        id: 'simpleProcess',
        name: 'Simple',
        isExecutable: true,
        targetNamespace: 'http://bpmn.io/schema/bpmn',
      },
      nodes: [
        {
          id: 'StartEvent_1',
          type: 'startEvent' as const,
          name: 'Start',
          position: { x: 100, y: 120 },
          size: { width: 36, height: 36 },
          properties: {},
        },
        {
          id: 'EndEvent_1',
          type: 'endEvent' as const,
          name: 'End',
          position: { x: 320, y: 120 },
          size: { width: 36, height: 36 },
          properties: {},
        },
      ],
      edges: [
        {
          id: 'Flow_1',
          source: 'StartEvent_1',
          target: 'EndEvent_1',
          name: '',
        },
      ],
    };

    const xml = await exportBpmnXml(diagram);
    const reimported = await importBpmnXml(xml);

    expect(reimported.nodes).toEqual(
      diagram.nodes.map((node) => ({
        ...node,
        size: { width: 120, height: 40 },
      })),
    );
    expect(reimported.edges[0].waypoints).toEqual([
      { x: 220, y: 140 },
      { x: 320, y: 140 },
    ]);
  });
});

describe('Model connection validation', () => {
  const startNode = {
    id: 'Start_1',
    type: 'startEvent' as const,
    name: 'Start',
    position: { x: 0, y: 0 },
    size: { width: 36, height: 36 },
    properties: {},
  };
  const taskNode = {
    id: 'Task_1',
    type: 'serviceTask' as const,
    name: 'Task',
    position: { x: 100, y: 0 },
    size: { width: 120, height: 80 },
    properties: {},
  };
  const endNode = {
    id: 'End_1',
    type: 'endEvent' as const,
    name: 'End',
    position: { x: 260, y: 0 },
    size: { width: 36, height: 36 },
    properties: {},
  };

  it('rejects incoming flows to start event', () => {
    expect(validateConnection(taskNode, startNode).valid).toBe(false);
  });

  it('rejects outgoing flows from end event', () => {
    expect(validateConnection(endNode, taskNode).valid).toBe(false);
  });

  it('rejects self-connections', () => {
    expect(validateConnection(taskNode, taskNode).valid).toBe(false);
  });

  it('allows valid connections', () => {
    expect(validateConnection(startNode, taskNode).valid).toBe(true);
    expect(validateConnection(taskNode, endNode).valid).toBe(true);
  });
});
