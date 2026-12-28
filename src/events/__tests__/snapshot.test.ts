import { describe, expect, it } from 'vitest';
import { sameSelection, selectionOf, toElementSnapshot } from '../snapshot';

const node = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  type: 'serviceTask',
  position: { x: 0, y: 0 },
  data: { name: id, size: { width: 100, height: 60 }, properties: {} },
  ...extra,
});

describe('snapshots', () => {
  it('includes bpmnType and hostRef on element snapshots', () => {
    const withRef = node('A', {
      data: { name: 'A', size: { width: 100, height: 60 }, properties: {}, hostRef: 'billing.charge' },
    });
    expect(toElementSnapshot(withRef)).toMatchObject({
      bpmnType: 'bpmn:ServiceTask',
      hostRef: 'billing.charge',
    });
    expect(toElementSnapshot(node('B'))).toMatchObject({ hostRef: null });
    expect(toElementSnapshot(node('C'), () => 'bpmn:Custom').bpmnType).toBe('bpmn:Custom');
  });

  it('derives the selection from the selected flags', () => {
    const selection = selectionOf(
      [node('A', { selected: true }), node('B'), node('C', { selected: true })],
      [{ id: 'F1', source: 'A', target: 'B', selected: true }, { id: 'F2', source: 'B', target: 'C' }],
    );
    expect(selection).toEqual({ elementIds: ['A', 'C'], connectionIds: ['F1'] });
  });

  it('compares selections without regard to order', () => {
    expect(
      sameSelection(
        { elementIds: ['A', 'B'], connectionIds: [] },
        { elementIds: ['B', 'A'], connectionIds: [] },
      ),
    ).toBe(true);
    expect(
      sameSelection({ elementIds: ['A'], connectionIds: [] }, { elementIds: [], connectionIds: ['A'] }),
    ).toBe(false);
  });
});
