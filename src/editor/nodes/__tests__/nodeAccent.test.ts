import { describe, expect, it } from 'vitest';
import { nodeAccentColor, nodeAccentSoft } from '../nodeAccent';
import type { BpmnNodeData } from '../../types';

const base: BpmnNodeData = {
  name: 'Task',
  size: { width: 100, height: 40 },
  properties: {},
};

describe('nodeAccentColor', () => {
  it('uses the palette accent when present', () => {
    expect(nodeAccentColor({ ...base, accentColor: '#ab12cd' }, 'serviceTask')).toBe('#ab12cd');
    expect(nodeAccentColor({ ...base, accentColor: 'var(--node-user)' }, 'serviceTask')).toBe(
      'var(--node-user)',
    );
  });

  it('falls back to the type default when no accent is set', () => {
    expect(nodeAccentColor(base, 'serviceTask')).toBe('var(--node-service)');
    expect(nodeAccentColor(base, 'userTask')).toBe('var(--node-user)');
    expect(nodeAccentColor(base, 'exclusiveGateway')).toBe('var(--node-decision)');
  });

  it('builds a soft tint from the accent', () => {
    expect(nodeAccentSoft({ ...base, accentColor: '#ff0000' }, 'serviceTask')).toContain('#ff0000');
  });
});
