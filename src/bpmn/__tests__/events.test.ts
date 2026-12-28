import { describe, expect, it } from 'vitest';
import { exportBpmnXml, importBpmnXml } from '../index';
import { validateDiagram } from '../../model';
import timerXml from '../__fixtures__/timer.bpmn?raw';
import scheduleXml from '../__fixtures__/schedule.bpmn?raw';
import messageXml from '../__fixtures__/message.bpmn?raw';

describe('catch events: Timer, Schedule, Message (R7 to R9)', () => {
  it('round-trips a timer with its ISO 8601 duration (AC7.2, AC7.3)', async () => {
    const importedFirst = await importBpmnXml(timerXml);

    const timer = importedFirst.nodes.find((n) => n.id === 'waitFiveMinutes');
    expect(timer?.type).toBe('timerEvent');
    expect(timer?.properties).toEqual({ duration: 'PT5M' });
    expect(validateDiagram(importedFirst)).toEqual([]);

    const exportedXml = await exportBpmnXml(importedFirst);
    expect(exportedXml).toContain('<bpmn:intermediateCatchEvent');
    expect(exportedXml).toContain('<bpmn:timerEventDefinition');
    expect(exportedXml).toContain(
      '<bpmn:timeDuration xsi:type="bpmn:tFormalExpression">PT5M</bpmn:timeDuration>',
    );

    const importedSecond = await importBpmnXml(exportedXml);
    expect(importedSecond).toEqual(importedFirst);
  });

  it('round-trips a schedule and keeps the date-time exactly (AC8.1, AC8.2)', async () => {
    const importedFirst = await importBpmnXml(scheduleXml);

    const schedule = importedFirst.nodes.find((n) => n.id === 'waitUntilYearEnd');
    expect(schedule?.type).toBe('scheduleEvent');
    expect(schedule?.properties).toEqual({ dateTime: '2026-12-31T09:00:00+01:00' });

    const exportedXml = await exportBpmnXml(importedFirst);
    expect(exportedXml).toContain(
      '<bpmn:timeDate xsi:type="bpmn:tFormalExpression">2026-12-31T09:00:00+01:00</bpmn:timeDate>',
    );
    // A schedule is a timer definition with timeDate, never with timeDuration.
    expect(exportedXml).not.toContain('<bpmn:timeDuration');

    const importedSecond = await importBpmnXml(exportedXml);
    expect(importedSecond).toEqual(importedFirst);
  });

  it('round-trips message events and shares one root bpmn:message per name (AC9.1 to AC9.3)', async () => {
    const importedFirst = await importBpmnXml(messageXml);

    const names = importedFirst.nodes
      .filter((n) => n.type === 'messageEvent')
      .map((n) => [n.id, n.properties]);
    expect(names).toEqual([
      ['waitOrder', { messageName: 'order.received' }],
      ['waitPayment', { messageName: 'payment.done' }],
      ['waitOrderAgain', { messageName: 'order.received' }],
    ]);

    const exportedXml = await exportBpmnXml(importedFirst);

    // Root elements: one bpmn:message per distinct name, written before the process.
    const messageTags = exportedXml.match(/<bpmn:message /g) ?? [];
    expect(messageTags).toHaveLength(2);
    expect(exportedXml).toContain('<bpmn:message id="Message_order_received" name="order.received"');
    expect(exportedXml.indexOf('<bpmn:message ')).toBeLessThan(exportedXml.indexOf('<bpmn:process'));

    // Both events with the same name reference the same message (AC9.2).
    const refs = exportedXml.match(/messageRef="([^"]+)"/g) ?? [];
    expect(refs).toEqual([
      'messageRef="Message_order_received"',
      'messageRef="Message_payment_done"',
      'messageRef="Message_order_received"',
    ]);

    const importedSecond = await importBpmnXml(exportedXml);
    expect(importedSecond).toEqual(importedFirst);
  });

  it('keeps a message event without a name valid XML by omitting messageRef', async () => {
    const importedFirst = await importBpmnXml(messageXml);
    const emptied = {
      ...importedFirst,
      nodes: importedFirst.nodes.map((n) =>
        n.id === 'waitOrder' ? { ...n, properties: { messageName: '   ' } } : n,
      ),
    };

    const exportedXml = await exportBpmnXml(emptied);
    expect(exportedXml).toContain('<bpmn:messageEventDefinition');
    // Only the two events that still have a name carry a messageRef.
    expect(exportedXml.match(/messageRef=/g) ?? []).toHaveLength(2);
    expect(exportedXml.match(/<bpmn:message /g) ?? []).toHaveLength(2);
  });
});
