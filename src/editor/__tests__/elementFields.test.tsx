import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReactFlowProvider } from '@xyflow/react';
import { diffSnapshots, type ElementSnapshot } from '@/events';
import {
  checkElementFields,
  checkFieldErrors,
  fieldViolations,
  fieldsOf,
  NO_HOST_FIELDS,
  paletteFieldsOf,
  withElementFields,
  withFieldErrors,
} from '../elementFields';
import { FieldsContext } from '../fieldsContext';
import { followHostErrors, NO_HOST_ERRORS } from '../hostErrors';
import { NodeFields } from '../nodes/NodeFields';
import { buildValidation, sameValidation } from '../validationState';

const el = (id: string): ElementSnapshot => ({
  id, type: 'serviceTask', bpmnType: 'bpmn:ServiceTask', hostRef: null, name: 'A',
  position: { x: 0, y: 0 }, size: { width: 100, height: 60 }, properties: {},
});
const snap = (...ids: string[]) => ({ elements: ids.map(el), connections: [] });
const node = (id = 'A', type = 'serviceTask', hostRef?: string) => ({ id, type, data: { hostRef } });
const palette = paletteFieldsOf([{ hostRef: 'h', inputs: [{ name: 'id', type: 'string' }], outputs: [{ name: 'id' }] }]);
const owner = node('A', 'serviceTask', 'h');

describe('element fields', () => {
  it('checks commands', () => {
    expect(checkElementFields('A', owner, null)).toBeNull();
    expect(checkElementFields('A', owner, {})).toBeNull();
    expect(checkElementFields('A', undefined, {})?.code).toBe('not_found');
    expect(checkElementFields('A', node('A', 'startEvent'), {})?.code).toBe('invalid_type');
    expect(checkElementFields('A', owner, undefined)?.code).toBe('invalid_fields');
    expect(checkElementFields('A', owner, { input: [] })?.code).toBe('invalid_fields');
    expect(checkElementFields('A', owner, { inputs: [{ name: 'a' }, { name: 'a' }] })?.code).toBe('invalid_fields');
    expect(checkFieldErrors('A', owner, { inputs: { id: 'Bad' } })).toBeNull();
    expect(checkFieldErrors('A', owner, { inputs: { id: '' } })?.code).toBe('invalid_errors');
    expect(checkFieldErrors('A', owner, ['x'])?.code).toBe('invalid_errors');
  });

  it('uses palette fields unless the element has its own', () => {
    expect(fieldsOf(owner, palette, NO_HOST_FIELDS)).toEqual({ inputs: [{ name: 'id', type: 'string' }], outputs: [{ name: 'id' }] });
    expect(fieldsOf(node(), palette, NO_HOST_FIELDS)).toBeUndefined();
    expect(fieldsOf(node('A', 'startEvent', 'h'), palette, NO_HOST_FIELDS)).toBeUndefined();
    const own = withElementFields(NO_HOST_FIELDS, 'A', { outputs: [{ name: 'user' }] });
    expect(withElementFields(own, 'A', { outputs: [{ name: 'user' }] })).toBe(own);
    expect(fieldsOf(owner, palette, own)).toEqual({ inputs: [], outputs: [{ name: 'user' }] });
    expect(fieldsOf(node(), palette, own)?.outputs).toHaveLength(1);
    expect(fieldsOf(owner, palette, withElementFields(own, 'A', {}))).toBeUndefined();
    expect(withElementFields(own, 'A', null).active.size).toBe(0);
  });

  it('turns errors of existing fields into violations', () => {
    const state = withFieldErrors(NO_HOST_FIELDS, 'A', { inputs: { id: 'Bad', later: 'Later' } });
    expect(withFieldErrors(state, 'A', { inputs: { id: 'Bad', later: 'Later' } })).toBe(state);
    expect(fieldsOf(owner, palette, state)?.outputs[0].error).toBeUndefined();
    const violations = fieldViolations([owner], palette, state);
    expect(violations).toEqual([{ elementId: 'A', ruleId: 'host', message: 'Bad', field: { direction: 'input', name: 'id' } }]);
    const later = withElementFields(state, 'A', { inputs: [{ name: 'later' }] });
    expect(fieldViolations([owner], palette, later).map((v) => v.message)).toEqual(['Later']);

    const other = fieldViolations([owner], palette, withFieldErrors(state, 'A', { outputs: { id: 'Bad' } }));
    const validation = buildValidation(violations, ['A']);
    expect(validation.elements.A).toEqual({
      valid: false,
      errors: [{ ruleId: 'host', message: 'Bad', source: 'host', field: { direction: 'input', name: 'id' } }],
    });
    expect(sameValidation(validation, buildValidation(other, ['A']))).toBe(false);
    expect(withFieldErrors(state, 'A', {}).active.size).toBe(0);
  });

  it('follows id changes and returns on undo only', () => {
    const start = { ...NO_HOST_ERRORS, fields: withElementFields(NO_HOST_FIELDS, 'A', { inputs: [{ name: 'a' }] }) };
    const renamed = followHostErrors(start, diffSnapshots(snap('A'), snap('B'), 'edit', 't'));
    expect([...renamed.fields!.active.keys()]).toEqual(['B']);
    const removed = followHostErrors(start, diffSnapshots(snap('A'), snap(), 'edit', 't'));
    expect(removed.fields!.active.size).toBe(0);
    expect(followHostErrors(removed, diffSnapshots(snap(), snap('A'), 'undo', 't')).fields!.active.has('A')).toBe(true);
    expect(followHostErrors(removed, diffSnapshots(snap(), snap('A'), 'edit', 't')).fields!.active.has('A')).toBe(false);
  });

  it('renders no toggle without fields', () => {
    const html = renderToStaticMarkup(
      <ReactFlowProvider>
        <FieldsContext.Provider value={{ open: null, show: () => {}, click: () => {} }}>
          <NodeFields />
        </FieldsContext.Provider>
      </ReactFlowProvider>,
    );
    expect(html).toBe('');
  });
});
