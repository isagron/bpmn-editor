import { describe, expect, it } from 'vitest';
import { addRevision2Elements, addRevision4Elements, addRevision5Elements, removePaletteNode, createDefaultPalette, validatePaletteConfig, type PaletteConfig } from '../index';

function childIds(config: PaletteConfig, folderId: string): string[] {
  return config.categories.find((c) => c.id === folderId)?.children.map((c) => c.id) ?? [];
}

/** A saved palette as revision 1 left it: the built-in palette without the revision-2 elements. */
function revision1Palette(): PaletteConfig {
  const config = createDefaultPalette();
  const strip = (ids: string[]) => {
    for (const category of config.categories) {
      category.children = category.children.filter((c) => !ids.includes(c.id));
    }
  };
  strip(['timer', 'schedule', 'message', 'action-nested-workflow', 'action-inline-sub-process']);
  return config;
}

describe('palette revision 2 upgrade', () => {
  it('adds the new built-in elements to their folders and keeps everything else', () => {
    const saved = revision1Palette();
    const upgraded = addRevision2Elements(saved, createDefaultPalette());

    expect(childIds(upgraded, 'events')).toEqual(['start', 'end', 'timer', 'schedule', 'message']);
    expect(childIds(upgraded, 'actions')).toEqual([
      'action-service-task',
      'action-external-task',
      'action-nested-workflow',
      'action-inline-sub-process',
    ]);
    expect(childIds(upgraded, 'flow-control')).toEqual(childIds(saved, 'flow-control'));
    expect(validatePaletteConfig(upgraded).ok).toBe(true);
  });

  it('does not duplicate an element the saved palette already has', () => {
    const saved = revision1Palette();
    const events = saved.categories.find((c) => c.id === 'events');
    events?.children.push({ id: 'timer', label: 'My timer', bpmnType: 'bpmn:IntermediateCatchEvent', eventDefinition: 'timer', icon: 'Timer' });

    const upgraded = addRevision2Elements(saved, createDefaultPalette());
    expect(childIds(upgraded, 'events').filter((id) => id === 'timer')).toHaveLength(1);
    expect(upgraded.categories.find((c) => c.id === 'events')?.children.find((c) => c.id === 'timer')).toMatchObject({
      label: 'My timer',
    });
  });

  it('leaves a folder alone when the user deleted it', () => {
    const saved = revision1Palette();
    saved.categories = saved.categories.filter((c) => c.id !== 'events');

    const upgraded = addRevision2Elements(saved, createDefaultPalette());
    expect(upgraded.categories.some((c) => c.id === 'events')).toBe(false);
    expect(childIds(upgraded, 'actions')).toContain('action-nested-workflow');
  });

  it('does not bring back revision-1 elements the user removed', () => {
    const saved = revision1Palette();
    saved.categories = saved.categories.map((c) => ({
      ...c,
      children: c.children.filter((child) => child.id !== 'start'),
    }));

    const upgraded = addRevision2Elements(saved, createDefaultPalette());
    expect(childIds(upgraded, 'events')).not.toContain('start');
  });

  it('is idempotent, so running it again changes nothing', () => {
    const once = addRevision2Elements(revision1Palette(), createDefaultPalette());
    const twice = addRevision2Elements(once, createDefaultPalette());
    expect(twice).toEqual(once);
  });
});

describe('palette revision 4 upgrade', () => {
  it('adds External Task after Service Task, once', () => {
    const saved = removePaletteNode(createDefaultPalette(), 'action-external-task');
    const upgraded = addRevision4Elements(saved, createDefaultPalette());
    expect(upgraded).toEqual(createDefaultPalette());
    expect(addRevision4Elements(upgraded, createDefaultPalette())).toEqual(upgraded);
  });

  it('appends External Task when Service Task was removed', () => {
    const saved = removePaletteNode(
      removePaletteNode(createDefaultPalette(), 'action-external-task'),
      'action-service-task',
    );
    expect(childIds(addRevision4Elements(saved, createDefaultPalette()), 'actions').at(-1)).toBe('action-external-task');
  });
});

describe('palette revision 5 upgrade', () => {
  it('adds Event Gateway to Flow Control, once', () => {
    const saved = removePaletteNode(createDefaultPalette(), 'event-gateway');
    const upgraded = addRevision5Elements(saved, createDefaultPalette());
    expect(upgraded).toEqual(createDefaultPalette());
    expect(addRevision5Elements(upgraded, createDefaultPalette())).toEqual(upgraded);
  });
});
