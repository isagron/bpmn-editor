import { describe, expect, it } from 'vitest';
import { importBpmnXml } from '../index';
import orderApprovalXml from '../__fixtures__/orderApproval.bpmn?raw';

const GAP = 40;

function overlaps(
  a: { position: { x: number; y: number }; size: { width: number; height: number } },
  b: { position: { x: number; y: number }; size: { width: number; height: number } },
): boolean {
  return (
    a.position.x < b.position.x + b.size.width + GAP &&
    a.position.x + a.size.width + GAP > b.position.x &&
    a.position.y < b.position.y + b.size.height + GAP &&
    a.position.y + a.size.height + GAP > b.position.y
  );
}

describe('imported diagram layout', () => {
  it('grows classic BPMN shapes to the editor cards and separates overlaps', async () => {
    const diagram = await importBpmnXml(orderApprovalXml);
    const validate = diagram.nodes.find((node) => node.id === 'validateOrder');
    const start = diagram.nodes.find((node) => node.id === 'startOrder');
    expect(validate?.size.width).toBeGreaterThanOrEqual(240);
    const gateway = diagram.nodes.find((node) => node.id === 'amountGateway');
    const notify = diagram.nodes.find((node) => node.id === 'notifyFinance');
    expect(start && validate && start.position.x + start.size.width).toBeLessThanOrEqual(validate!.position.x);
    expect(gateway && notify && gateway.position.x + gateway.size.width).toBeLessThanOrEqual(notify!.position.x);

    for (let i = 0; i < diagram.nodes.length; i++) {
      for (let j = i + 1; j < diagram.nodes.length; j++) {
        expect(overlaps(diagram.nodes[i], diagram.nodes[j])).toBe(false);
      }
    }
  });
});
