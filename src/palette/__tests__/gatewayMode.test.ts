import { describe, expect, it } from 'vitest';
import { addRevision3Elements, createDefaultPalette, flattenPaletteElements, resolvePaletteTree, validatePaletteConfig, type PaletteConfig } from '../index';

const palette = (children: unknown[]) => ({ version: 1, categories: [{ id: 'flow-control', label: 'F', children }] }) as PaletteConfig;
const old = { id: 'parallel', label: 'Parallel', bpmnType: 'bpmn:ParallelGateway', icon: 'GitFork' };

describe('palette gatewayMode', () => {
  it('validates and resolves the mode', () => {
    expect(validatePaletteConfig(palette([{ ...old, gatewayMode: 'join' }])).ok).toBe(true);
    expect(validatePaletteConfig(palette([{ ...old, gatewayMode: 'x' }])).ok).toBe(false);
    expect(validatePaletteConfig(palette([{ ...old, bpmnType: 'bpmn:ExclusiveGateway', gatewayMode: 'fork' }])).ok).toBe(false);
    const modes = flattenPaletteElements(resolvePaletteTree(createDefaultPalette())).filter((e) => e.gatewayMode);
    expect(modes.map((e) => e.gatewayMode)).toEqual(['fork', 'join', 'fork', 'join']);
  });

  it('upgrades saved palettes once', () => {
    const next = addRevision3Elements(palette([old]), createDefaultPalette());
    expect(next.categories[0].children).toMatchObject([
      { id: 'parallel', label: 'Parallel fork', gatewayMode: 'fork' },
      { id: 'parallel-join', gatewayMode: 'join' },
    ]);
    expect(addRevision3Elements(next, createDefaultPalette())).toEqual(next);
  });
});
