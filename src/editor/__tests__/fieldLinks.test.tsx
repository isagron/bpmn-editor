import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { diffSnapshots, type ElementSnapshot } from '@/events';
import { checkFieldLinks, linkedFields, NO_HOST_LINKS, withFieldLinks, type HostLinks } from '../fieldLinks';
import { FieldsContext } from '../fieldsContext';
import { followHostErrors, NO_HOST_ERRORS } from '../hostErrors';
import { FieldRow } from '../nodes/NodeFields';
import { NodeLinkGlow } from '../nodes/NodeLinkGlow';

vi.mock('@xyflow/react', async (original) => ({ ...(await original<object>()), useNodeId: () => 'A' }));

const el = (id: string): ElementSnapshot => ({
  id, type: 'serviceTask', bpmnType: 'bpmn:ServiceTask', hostRef: null, name: 'A',
  position: { x: 0, y: 0 }, size: { width: 100, height: 60 }, properties: {},
});
const snap = (...ids: string[]) => ({ elements: ids.map(el), connections: [] });
const fields = { inputs: [{ name: 'in' }, { name: 'other' }], outputs: [{ name: 'out' }, { name: 'more' }] };
const node = (id: string, name = `Node ${id}`, type = 'serviceTask') => ({ id, type, data: { name, fields } });
const owners = [node('A'), node('B'), node('C', ''), node('S', 'Start', 'startEvent')];
const link = (elementId: string, output = 'out') => ({ elementId, output });
const input = { direction: 'input', name: 'in' } as const;
const output = { direction: 'output', name: 'out' } as const;
const ends = (state: HostLinks, id: string, field: typeof input | typeof output, list = owners) =>
  linkedFields(state, list, id, field).map((l) => `${l.elementId}.${l.field}`);

describe('field links', () => {
  it('checks commands', () => {
    const code = (links: unknown, id = 'A') => checkFieldLinks(id, owners, links)?.code ?? null;
    expect(code({})).toBeNull();
    expect(code({ in: [link('B'), link('C')], other: [] })).toBeNull();
    expect(code({}, 'X')).toBe('not_found');
    expect(code({ in: [link('X')] })).toBe('not_found');
    expect(code({}, 'S')).toBe('invalid_type');
    expect(code({ in: [link('S')] })).toBe('invalid_type');
    for (const bad of [null, [], { in: link('B') }, { ' ': [] }, { in: [{ elementId: 'B' }] }, { in: [link('A')] }]) {
      expect(code(bad)).toBe('invalid_links');
    }
  });

  it('replaces, deduplicates and clears links', () => {
    const state = withFieldLinks(NO_HOST_LINKS, 'A', { in: [link('B'), link('B')], other: [] });
    expect([...state.active.get('A')!]).toEqual([['in', [link('B')]]]);
    expect(withFieldLinks(state, 'A', { in: [link('B')] })).toBe(state);
    expect(ends(withFieldLinks(state, 'A', { in: [link('C')] }), 'A', input)).toEqual(['C.out']);
    expect(withFieldLinks(state, 'A', {}).active.size).toBe(0);
  });

  it('finds linked fields in both directions', () => {
    let state = withFieldLinks(NO_HOST_LINKS, 'A', { in: [link('B'), link('C'), link('B', 'more')] });
    state = withFieldLinks(state, 'C', { in: [link('B')], other: [link('B')] });
    expect(ends(state, 'A', input)).toEqual(['B.out', 'C.out', 'B.more']);
    expect(ends(state, 'B', output)).toEqual(['A.in', 'C.in', 'C.other']);
    expect(ends(state, 'A', output)).toEqual([]);
    expect(linkedFields(state, owners, 'A', input).map((l) => l.elementName)).toEqual(['Node B', 'C', 'Node B']);
  });

  it('ignores links until both fields exist', () => {
    const state = withFieldLinks(NO_HOST_LINKS, 'A', { in: [link('B', 'later')], later: [link('B')] });
    expect(ends(state, 'A', input)).toEqual([]);
    expect(ends(state, 'B', output)).toEqual([]);
    const later = { inputs: [{ name: 'in' }, { name: 'later' }], outputs: [{ name: 'out' }, { name: 'later' }] };
    const grown = ['A', 'B'].map((id) => ({ id, type: 'serviceTask', data: { name: id, fields: later } }));
    expect(ends(state, 'A', input, grown)).toEqual(['B.later']);
    expect(ends(state, 'B', output, grown)).toEqual(['A.later']);
  });

  it('follows both ends through id changes and removals', () => {
    const start = withFieldLinks(NO_HOST_LINKS, 'A', { in: [link('B')] });
    const step = (links: HostLinks, before: string[], after: string[], cause: 'edit' | 'undo' = 'edit') =>
      followHostErrors({ ...NO_HOST_ERRORS, links }, diffSnapshots(snap(...before), snap(...after), cause, 't')).links!;
    const all = ['A', 'B', 'X', 'Y'].map((id) => node(id));
    expect(ends(step(start, ['A', 'B'], ['X', 'B']), 'X', input, all)).toEqual(['B.out']);
    expect(ends(step(start, ['A', 'B'], ['A', 'Y']), 'A', input, all)).toEqual(['Y.out']);

    const noTarget = step(start, ['A', 'B'], ['B']);
    expect(ends(noTarget, 'B', output)).toEqual([]);
    expect(ends(step(noTarget, ['B'], ['A', 'B'], 'undo'), 'B', output)).toEqual(['A.in']);
    expect(ends(step(step(noTarget, ['B'], ['Y']), ['Y'], ['A', 'Y'], 'undo'), 'A', input, all)).toEqual(['Y.out']);

    const noSource = step(start, ['A', 'B'], ['A']);
    expect(ends(noSource, 'A', input, [node('A')])).toEqual([]);
    expect(ends(step(noSource, ['A'], ['A', 'B'], 'undo'), 'A', input)).toEqual(['B.out']);
    expect(step(noSource, ['A'], ['A', 'B']).active.size).toBe(0);
  });

  it('renders the selected field and the glow', () => {
    const linked = [{ elementId: 'B', elementName: 'Get user', field: 'user' }];
    const row = renderToStaticMarkup(<FieldRow field={{ name: 'in' }} direction="input" selected={{ field: input, linked }} />);
    expect(row).toContain('aria-pressed="true"');
    expect(row).toContain('from Get user · user');
    const used = renderToStaticMarkup(
      <FieldRow field={{ name: 'out', error: 'Bad' }} direction="output" selected={{ field: output, linked }} />,
    );
    expect(used).toContain('used by Get user · user');
    expect(used).toContain('var(--danger)');
    expect(renderToStaticMarkup(<FieldRow field={{ name: 'in' }} direction="input" selected={null} />)).toContain('aria-pressed="false"');

    const glow = (id: string) =>
      renderToStaticMarkup(
        <FieldsContext.Provider value={{ open: null, glowing: new Set([id]), show: () => {}, click: () => {} }}>
          <NodeLinkGlow />
        </FieldsContext.Provider>,
      );
    expect(glow('A')).toContain('bpmn-link-glow');
    expect(glow('B')).toBe('');
  });
});
