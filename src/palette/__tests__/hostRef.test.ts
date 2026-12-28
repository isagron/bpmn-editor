import { describe, expect, it } from 'vitest';
import { flattenPaletteElements, resolvePaletteTree, validatePaletteConfig } from '../index';

function paletteWith(children: unknown[]) {
  return {
    version: 1,
    categories: [{ id: 'billing', label: 'Billing', children }],
  };
}

const charge = {
  id: 'charge',
  label: 'Charge card',
  bpmnType: 'bpmn:ServiceTask',
  icon: 'CreditCard',
  hostRef: 'billing.chargeCard',
};

describe('palette hostRef', () => {
  it('accepts unique host refs and copies them onto resolved elements', () => {
    const result = validatePaletteConfig(
      paletteWith([charge, { ...charge, id: 'refund', hostRef: 'billing.refund' }]),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const elements = flattenPaletteElements(resolvePaletteTree(result.config));
    expect(elements.map((e) => e.hostRef)).toEqual(['billing.chargeCard', 'billing.refund']);
  });

  it('leaves hostRef out for plain BPMN elements', () => {
    const { hostRef: _unused, ...plain } = charge;
    const result = validatePaletteConfig(paletteWith([plain]));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [element] = flattenPaletteElements(resolvePaletteTree(result.config));
    expect(element.hostRef).toBeUndefined();
  });

  it('rejects a host ref used twice, naming both places', () => {
    const result = validatePaletteConfig(paletteWith([charge, { ...charge, id: 'charge-2' }]));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual([
      expect.objectContaining({
        path: 'categories[0].children[1].hostRef',
        message: expect.stringContaining('categories[0].children[0].hostRef'),
      }),
    ]);
  });

  it('rejects an empty host ref', () => {
    const result = validatePaletteConfig(paletteWith([{ ...charge, hostRef: '  ' }]));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]).toMatchObject({ path: 'categories[0].children[0].hostRef' });
  });
});
