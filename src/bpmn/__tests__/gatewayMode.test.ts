import { describe, expect, it } from 'vitest';
import { exportBpmnXml, importBpmnXml } from '../index';
import xml from '../__fixtures__/parallelFulfillment.bpmn?raw';

describe('gateway mode in BPMN', () => {
  it('leaves an unspecified mode unset', async () => {
    const diagram = await importBpmnXml(xml);
    expect(diagram.nodes.find((n) => n.id === 'forkGw')?.properties).toEqual({});
    expect(await exportBpmnXml(diagram)).not.toContain('gatewayDirection');
    const mixed = await importBpmnXml(xml.replace('id="forkGw"', 'id="forkGw" gatewayDirection="Mixed"'));
    expect(mixed.nodes.find((n) => n.id === 'forkGw')?.properties).toEqual({});
  });

  it('round-trips gatewayDirection', async () => {
    const diagram = await importBpmnXml(
      xml.replace('id="forkGw"', 'id="forkGw" gatewayDirection="Diverging"')
        .replace('id="joinGw"', 'id="joinGw" gatewayDirection="Converging"'),
    );
    expect(diagram.nodes.find((n) => n.id === 'forkGw')?.properties).toEqual({ gatewayMode: 'fork' });
    expect(diagram.nodes.find((n) => n.id === 'joinGw')?.properties).toEqual({ gatewayMode: 'join' });
    const out = await exportBpmnXml(diagram);
    expect(out).toContain('gatewayDirection="Diverging"');
    expect(out).toContain('gatewayDirection="Converging"');
  });
});
