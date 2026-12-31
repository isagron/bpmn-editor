import { describe, expect, it } from 'vitest';
import { diffSnapshots, type ElementSnapshot } from '@/events';
import { buildPaletteDocument, flattenPaletteElements, resolvePaletteTree, validatePaletteConfig } from '@/palette';
import {
  actionsOf,
  checkActionDrafts,
  checkElementActionsCommand,
  currentIdOf,
  draftsToActions,
  NO_HOST_ACTIONS,
  paletteActionsOf,
  withElementActions,
} from '../elementActions';
import { toElementActionDetail } from '../hostActions';
import { followHostErrors, NO_HOST_ERRORS } from '../hostErrors';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>';
const send = { id: 'send', label: 'Send', icon: 'Rocket' };
const check = (extra: Record<string, unknown>, customIconIds: string[] = []) =>
  validatePaletteConfig(
    {
      version: 1,
      categories: [
        { id: 'f', label: 'F', children: [{ id: 'e', label: 'E', bpmnType: 'bpmn:StartEvent', icon: 'Cog', hostRef: 'h', ...extra }] },
      ],
    },
    { customIconIds },
  );
const paths = (extra: Record<string, unknown>) => check(extra).errors.map((e) => e.path.replace('categories[0].children[0].', ''));

const el = (id: string): ElementSnapshot => ({
  id, type: 'startEvent', bpmnType: 'bpmn:StartEvent', hostRef: null, name: 'A',
  position: { x: 0, y: 0 }, size: { width: 40, height: 40 }, properties: {},
});
const snap = (...ids: string[]) => ({ elements: ids.map(el), connections: [] });
const node = (hostRef?: string) => ({ id: 'A', data: { hostRef } });

describe('palette actions', () => {
  it('accepts every kind of icon on any element type', () => {
    const actions = [send, { label: 'A', icon: 'Cog' }, { label: 'B', icon: 'custom:stamp' }, { label: 'C', icon: SVG }];
    const result = check({ actions }, ['stamp']);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(flattenPaletteElements(resolvePaletteTree(result.config))[0].actions).toEqual(actions);
    const doc = buildPaletteDocument(result.config, { stamp: { id: 'stamp', name: 'Stamp', svg: SVG } });
    expect(Object.keys(doc.customIcons ?? {})).toEqual(['stamp']);
  });

  it('rejects invalid actions with their path', () => {
    expect(paths({ hostRef: undefined, actions: [send] })).toEqual(['actions']);
    expect(paths({ actions: {} })).toEqual(['actions']);
    expect(
      paths({
        actions: ['x', { icon: 'Cog' }, { label: 'a' }, { label: 'b', icon: 'Nope' }, { label: 'c', icon: 'custom:no' },
          { label: 'd', icon: 'Cog', id: '' }, { label: 'e', icon: 'Cog', other: 1 }, send, send],
      }),
    ).toEqual(['actions[0]', 'actions[1].label', 'actions[2].icon', 'actions[3].icon', 'actions[4].icon', 'actions[5].id',
      'actions[6].other', 'actions[8].id']);
    expect(paths({ actions: [{ label: 'send', icon: 'Cog' }, send] })).toEqual(['actions[1].id']);
  });
});

describe('element actions', () => {
  const palette = paletteActionsOf([{ hostRef: 'h', actions: [{ label: 'Go', icon: 'Cog' }] }, { hostRef: 'bad', actions: [{ label: 'x', icon: '?' }] }]);

  it('checks commands', () => {
    expect(checkElementActionsCommand('A', false, [])?.code).toBe('not_found');
    expect(checkElementActionsCommand('A', true, null)).toBeNull();
    expect(checkElementActionsCommand('A', true, [send])).toBeNull();
    expect(checkElementActionsCommand('A', true, undefined)?.code).toBe('invalid_actions');
    expect(checkElementActionsCommand('A', true, [{ label: 'x' }])).toEqual({ code: 'invalid_actions', message: 'actions[0].icon: icon is required.' });
  });

  it('uses palette actions unless the element has its own', () => {
    expect(actionsOf(node('h'), palette, NO_HOST_ACTIONS)).toEqual([{ id: 'Go', label: 'Go', icon: 'Cog' }]);
    expect(actionsOf(node('bad'), palette, NO_HOST_ACTIONS)).toEqual([]);
    expect(actionsOf(node(), palette, NO_HOST_ACTIONS)).toEqual([]);
    const own = withElementActions(NO_HOST_ACTIONS, 'A', [send]);
    expect(withElementActions(own, 'A', [{ ...send }])).toBe(own);
    expect(actionsOf(node(), palette, own)).toEqual([send]);
    expect(actionsOf(node('h'), palette, withElementActions(own, 'A', []))).toEqual([]);
    expect(actionsOf(node('h'), palette, withElementActions(own, 'A', null))[0].id).toBe('Go');
  });

  it('follows id changes and returns on undo only', () => {
    const start = { ...NO_HOST_ERRORS, actions: withElementActions(NO_HOST_ACTIONS, 'A', [send]) };
    const rename = diffSnapshots(snap('A'), snap('B'), 'edit', 't');
    expect(currentIdOf('A', rename)).toBe('B');
    expect([...followHostErrors(start, rename).actions!.active.keys()]).toEqual(['B']);
    const removed = followHostErrors(start, diffSnapshots(snap('A'), snap(), 'edit', 't'));
    expect(removed.actions!.active.size).toBe(0);
    expect(followHostErrors(removed, diffSnapshots(snap(), snap('A'), 'undo', 't')).actions!.active.has('A')).toBe(true);
    expect(followHostErrors(removed, diffSnapshots(snap(), snap('A'), 'edit', 't')).actions!.active.has('A')).toBe(false);
  });

  it('describes a click', () => {
    expect(toElementActionDetail(send, { id: 'A' })).toEqual({ actionId: 'send', label: 'Send', menu: 'element', elementId: 'A', hostRef: null });
  });

  it('checks and converts form rows', () => {
    const row = (key: number, label: string, id = '') => ({ key, label, id, icon: 'Cog' });
    const errors = checkActionDrafts([row(1, ' '), row(2, 'Go'), row(3, 'Go'), row(4, 'Other', 'Go')]);
    expect([...errors].map(([key, e]) => [key, e.field])).toEqual([[1, 'label'], [3, 'label'], [4, 'id']]);
    expect(draftsToActions([row(1, ' Go ', ' '), row(2, 'Run', 'run')])).toEqual([{ label: 'Go', icon: 'Cog' }, { id: 'run', label: 'Run', icon: 'Cog' }]);
  });
});
