import { describe, expect, it } from 'vitest';
import { flattenPaletteElements, resolvePaletteTree, validatePaletteConfig } from '../index';

const check = (extra: Record<string, unknown>) =>
  validatePaletteConfig({
    version: 1,
    categories: [
      {
        id: 'f',
        label: 'F',
        children: [{ id: 'e', label: 'E', bpmnType: 'bpmn:ServiceTask', icon: 'Cog', hostRef: 'h', ...extra }],
      },
    ],
  });
const paths = (extra: Record<string, unknown>) => check(extra).errors.map((e) => e.path.replace('categories[0].children[0].', ''));

describe('palette fields', () => {
  it('accepts and resolves inputs and outputs, also with a shared name', () => {
    const result = check({ inputs: [{ name: 'id', type: 'string' }], outputs: [{ name: 'id' }], taskDefinition: 'external' });
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(flattenPaletteElements(resolvePaletteTree(result.config))[0]).toMatchObject({
      nodeType: 'externalTask',
      taskDefinition: 'external',
      inputs: [{ name: 'id', type: 'string' }],
      outputs: [{ name: 'id' }],
    });
  });

  it('rejects invalid fields', () => {
    expect(paths({ inputs: {} })).toEqual(['inputs']);
    expect(paths({ inputs: ['a', { name: ' ' }, { name: 'a', type: 3 }, { name: 'a' }] })).toEqual([
      'inputs[0]',
      'inputs[1].name',
      'inputs[2].type',
      'inputs[3].name',
    ]);
    expect(paths({ hostRef: undefined, outputs: [] })).toEqual(['outputs']);
    expect(paths({ bpmnType: 'bpmn:StartEvent', inputs: [] })).toEqual(['inputs']);
  });

  it('rejects an invalid taskDefinition', () => {
    expect(paths({ taskDefinition: 'other' })).toEqual(['taskDefinition']);
    expect(paths({ bpmnType: 'bpmn:UserTask', taskDefinition: 'external' })).toEqual(['taskDefinition']);
  });
});
