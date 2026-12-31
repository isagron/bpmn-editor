import { describe, expect, it } from 'vitest';
import {
  addElementToFolder,
  collectPaletteIds,
  createDefaultPalette,
  flattenPaletteElements,
  migrateLegacyActions,
  parsePaletteJson,
  removePaletteNode,
  resolvePaletteTree,
  validatePaletteConfig,
  type PaletteConfig,
  type PaletteElement,
} from '../index';

const validMinimal = (): PaletteConfig => ({
  version: 1,
  categories: [
    {
      id: 'events',
      label: 'Events',
      icon: 'Play',
      color: 'node-start',
      children: [{ id: 'start', label: 'Start', bpmnType: 'bpmn:StartEvent', icon: 'Play' }],
    },
  ],
});

function errorPaths(input: unknown): string[] {
  const result = validatePaletteConfig(input);
  return result.ok ? [] : result.errors.map((e) => e.path);
}

describe('validatePaletteConfig', () => {
  it('accepts the built-in default palette', () => {
    const result = validatePaletteConfig(createDefaultPalette());
    expect(result.ok).toBe(true);
  });

  it('accepts a folder at any depth and an empty folder (R3.1, R3.2)', () => {
    const input = validMinimal();
    input.categories[0].children.push({
      id: 'payments',
      label: 'Payments',
      children: [
        {
          id: 'charge',
          label: 'Charge Card',
          bpmnType: 'bpmn:ServiceTask',
          icon: 'CreditCard',
          defaultName: 'Charge Card',
        },
      ],
    });
    input.categories.push({ id: 'inputs', label: 'Inputs', children: [] });
    expect(validatePaletteConfig(input).ok).toBe(true);
  });

  it('rejects a node that is both a folder and an element (R3.1)', () => {
    const input = validMinimal();
    input.categories[0].children.push({
      id: 'mixed',
      label: 'Mixed',
      bpmnType: 'bpmn:ServiceTask',
      icon: 'Cog',
      children: [],
    } as unknown as PaletteElement);
    expect(errorPaths(input)).toContain('categories[0].children[1]');
  });

  it('rejects an element with an unknown BPMN type and reports its JSON path', () => {
    const input = validMinimal();
    input.categories[0].children.push({
      id: 'bad',
      label: 'Bad',
      bpmnType: 'bpmn:NotAType',
      icon: 'Cog',
    });
    expect(errorPaths(input)).toEqual(['categories[0].children[1].bpmnType']);
  });

  it('reports an unknown icon name with its JSON path (R3.8)', () => {
    const input = validMinimal();
    input.categories[0].children[0] = {
      id: 'start',
      label: 'Start',
      bpmnType: 'bpmn:StartEvent',
      icon: 'PlayCircle',
    };
    expect(errorPaths(input)).toEqual(['categories[0].children[0].icon']);
  });

  it('rejects custom icon references that are not in the library (R3.5e)', () => {
    const input = validMinimal();
    input.categories[0].children[0].icon = 'custom:missing';
    expect(errorPaths(input)).toEqual(['categories[0].children[0].icon']);

    const withLibrary = validatePaletteConfig(input, { customIconIds: new Set(['missing']) });
    expect(withLibrary.ok).toBe(true);
  });

  it('rejects an invalid color and accepts tokens and hex values (R3.6)', () => {
    const input = validMinimal();
    input.categories[0].color = 'not-a-color';
    expect(errorPaths(input)).toEqual(['categories[0].color']);

    input.categories[0].color = '#4f46e5';
    expect(validatePaletteConfig(input).ok).toBe(true);
  });

  it('rejects duplicate ids across the whole tree', () => {
    const input = validMinimal();
    input.categories[0].children.push({
      id: 'start',
      label: 'Again',
      bpmnType: 'bpmn:EndEvent',
      icon: 'Flag',
    });
    expect(errorPaths(input)).toEqual(['categories[0].children[1].id']);
  });

  it('rejects a wrong version and non-folder root categories', () => {
    const wrongVersion = { ...validMinimal(), version: 2 };
    expect(errorPaths(wrongVersion)).toContain('version');

    const rootElement = {
      version: 1,
      categories: [{ id: 'x', label: 'X', bpmnType: 'bpmn:StartEvent', icon: 'Play' }],
    };
    expect(errorPaths(rootElement)).toEqual(['categories[0]']);
  });

  it('reports invalid JSON text at the root path', () => {
    const result = parsePaletteJson('{ not json');
    expect(result.ok).toBe(false);
    expect(result.errors[0].path).toBe('');
  });
});

describe('resolvePaletteTree (color inheritance, R3.7)', () => {
  it('uses the nearest folder color and lets an element override it', () => {
    const config: PaletteConfig = {
      version: 1,
      categories: [
        {
          id: 'gateways',
          label: 'Gateways',
          color: 'node-decision',
          children: [
            {
              id: 'nested',
              label: 'Nested',
              children: [
                { id: 'a', label: 'A', bpmnType: 'bpmn:ExclusiveGateway', icon: 'GitBranch' },
                {
                  id: 'b',
                  label: 'B',
                  bpmnType: 'bpmn:ParallelGateway',
                  icon: 'GitFork',
                  color: 'node-parallel',
                },
              ],
            },
          ],
        },
      ],
    };

    const [root] = resolvePaletteTree(config);
    const [nested] = root.children;
    expect(nested.kind).toBe('folder');
    if (nested.kind !== 'folder') return;

    const [a, b] = nested.children;
    expect(a).toMatchObject({ kind: 'element', color: 'var(--node-decision)', nodeType: 'exclusiveGateway' });
    expect(b).toMatchObject({ kind: 'element', color: 'var(--node-parallel)', nodeType: 'parallelGateway' });
  });

  it('updates every descendant when the folder color changes (AC3.4)', () => {
    const build = (color: string): PaletteConfig => ({
      version: 1,
      categories: [
        {
          id: 'f',
          label: 'F',
          color,
          children: [{ id: 'e', label: 'E', bpmnType: 'bpmn:ServiceTask', icon: 'Cog' }],
        },
      ],
    });
    const before = flattenPaletteElements(resolvePaletteTree(build('node-service')));
    const after = flattenPaletteElements(resolvePaletteTree(build('#ff0000')));
    expect(before[0].color).toBe('var(--node-service)');
    expect(after[0].color).toBe('#ff0000');
  });
});

describe('palette editing helpers', () => {
  it('adds an element to a nested folder without mutating the input', () => {
    const config = validMinimal();
    const element: PaletteElement = {
      id: 'end',
      label: 'End',
      bpmnType: 'bpmn:EndEvent',
      icon: 'Flag',
    };
    const next = addElementToFolder(config, 'events', element);
    expect(next.categories[0].children.map((c) => c.id)).toEqual(['start', 'end']);
    expect(config.categories[0].children).toHaveLength(1);
  });

  it('removes a node by id from anywhere in the tree', () => {
    const config = validMinimal();
    const next = removePaletteNode(config, 'start');
    expect(collectPaletteIds(next)).toEqual(new Set(['events']));
  });
});

describe('legacy action migration', () => {
  it('moves old action templates into the Actions folder and skips duplicates', () => {
    const base = createDefaultPalette();
    const migrated = migrateLegacyActions(base, [
      { id: 'action-service-task', name: 'Service Task', type: 'serviceTask' },
      { id: 'action-1', name: 'Charge Card', type: 'serviceTask' },
    ]);

    const actions = migrated.categories.find((c) => c.id === 'actions');
    // Built-in actions stay first, the duplicate is skipped, and the new legacy action is appended.
    expect(actions?.children.map((c) => c.id)).toEqual([
      'action-service-task',
      'action-external-task',
      'action-nested-workflow',
      'action-inline-sub-process',
      'action-1',
    ]);
    expect(actions?.children[4]).toMatchObject({
      label: 'Charge Card',
      bpmnType: 'bpmn:ServiceTask',
      defaultName: 'Charge Card',
    });
    expect(validatePaletteConfig(migrated).ok).toBe(true);
  });

  it('keeps the Inputs folder empty in the default palette (R1.1, AC1.1)', () => {
    const inputs = createDefaultPalette().categories.find((c) => c.id === 'inputs');
    expect(inputs?.children).toEqual([]);
  });

  it('adds a user task under Inputs and leaves other folders unchanged (AC1.2, AC2.4)', () => {
    const base = createDefaultPalette();
    const next = addElementToFolder(base, 'inputs', {
      id: 'approve',
      label: 'Approve Request',
      bpmnType: 'bpmn:UserTask',
      icon: 'UserRound',
      defaultName: 'Approve Request',
    });

    const inputs = resolvePaletteTree(next).find((c) => c.id === 'inputs');
    expect(inputs?.children).toHaveLength(1);
    expect(inputs?.children[0]).toMatchObject({
      kind: 'element',
      id: 'approve',
      nodeType: 'userTask',
      color: 'var(--node-service)',
    });

    const eventsBefore = base.categories.find((c) => c.id === 'events');
    const eventsAfter = next.categories.find((c) => c.id === 'events');
    expect(eventsAfter).toEqual(eventsBefore);
    expect(validatePaletteConfig(next).ok).toBe(true);
  });

  it('adds an element to a nested folder without touching its siblings', () => {
    const config: PaletteConfig = {
      version: 1,
      categories: [
        {
          id: 'actions',
          label: 'Actions',
          children: [
            { id: 'payments', label: 'Payments', children: [] },
            { id: 'shipping', label: 'Shipping', children: [] },
          ],
        },
      ],
    };
    const next = addElementToFolder(config, 'payments', {
      id: 'charge',
      label: 'Charge Card',
      bpmnType: 'bpmn:ServiceTask',
      icon: 'CreditCard',
    });
    const [actions] = next.categories;
    expect(actions.children[0]).toMatchObject({ id: 'payments', children: [expect.objectContaining({ id: 'charge' })] });
    expect(actions.children[1]).toEqual(config.categories[0].children[1]);
  });
});
