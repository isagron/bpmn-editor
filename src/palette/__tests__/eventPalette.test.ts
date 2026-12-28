import { describe, expect, it } from 'vitest';
import { createDefaultPalette, flattenPaletteElements, resolvePaletteTree, validatePaletteConfig } from '../index';

function errorPaths(children: unknown[]): string[] {
  const result = validatePaletteConfig({
    version: 1,
    categories: [{ id: 'events', label: 'Events', children }],
  });
  return result.ok ? [] : result.errors.map((e) => e.path);
}

describe('event elements in the palette (Stories 7 to 9)', () => {
  it('the built-in Events folder offers Timer, Schedule and Message with their node types', () => {
    const elements = flattenPaletteElements(resolvePaletteTree(createDefaultPalette()));
    const events = elements.filter((e) => e.bpmnType === 'bpmn:IntermediateCatchEvent');

    expect(events.map((e) => [e.label, e.eventDefinition, e.nodeType])).toEqual([
      ['Timer', 'timer', 'timerEvent'],
      ['Schedule', 'schedule', 'scheduleEvent'],
      ['Message', 'message', 'messageEvent'],
    ]);
    expect(events.every((e) => e.color === 'var(--node-catch)')).toBe(true);
  });

  it('accepts a catch event that names its event definition', () => {
    expect(
      errorPaths([
        { id: 'wait', label: 'Wait', bpmnType: 'bpmn:IntermediateCatchEvent', eventDefinition: 'timer', icon: 'Timer' },
      ]),
    ).toEqual([]);
  });

  it('rejects a catch event with no event definition, because its type is ambiguous', () => {
    expect(
      errorPaths([{ id: 'wait', label: 'Wait', bpmnType: 'bpmn:IntermediateCatchEvent', icon: 'Timer' }]),
    ).toEqual(['categories[0].children[0].bpmnType']);
  });

  it('rejects an unknown event definition', () => {
    expect(
      errorPaths([
        { id: 'wait', label: 'Wait', bpmnType: 'bpmn:IntermediateCatchEvent', eventDefinition: 'signal', icon: 'Timer' },
      ]),
    ).toEqual(['categories[0].children[0].eventDefinition']);
  });

  it('rejects an event definition on an element type that does not take one', () => {
    expect(
      errorPaths([
        { id: 'task', label: 'Task', bpmnType: 'bpmn:ServiceTask', eventDefinition: 'timer', icon: 'Cog' },
      ]),
    ).toEqual(['categories[0].children[0].bpmnType']);
  });
});
