import type { CanvasEvent } from '@/events';
import {
  FIELD_LISTS,
  checkFieldList,
  copyFields,
  directionOf,
  isFieldObject,
  supportsFields,
  type ElementField,
  type ElementFields,
  type FieldList,
  type ValidationViolation,
} from '@/model';
import type { CommandError } from './commandTypes';

export type ResolvedFields = Record<FieldList, ElementField[]>;
type ResolvedErrors = Record<FieldList, ReadonlyMap<string, string>>;

/** A field as the canvas shows it. */
export interface ShownField extends ElementField {
  error?: string;
}
export type ShownFields = Record<FieldList, ShownField[]>;

interface Entry {
  /** Replaces the palette fields when set. */
  fields?: ResolvedFields;
  errors?: ResolvedErrors;
}

/** Fields and field errors the host sets per element. Same lifecycle as host errors. */
export interface HostFields {
  active: ReadonlyMap<string, Entry>;
  removed: ReadonlyMap<string, Entry>;
}

export const NO_HOST_FIELDS: HostFields = { active: new Map(), removed: new Map() };

/** Fields declared on palette entries, by hostRef. */
export type PaletteFields = ReadonlyMap<string, ResolvedFields>;

export interface FieldOwner {
  id: string;
  type?: string;
  data: { hostRef?: string };
}

const resolve = (fields: ElementFields): ResolvedFields => ({
  inputs: copyFields(fields.inputs),
  outputs: copyFields(fields.outputs),
});

export function paletteFieldsOf(elements: readonly (ElementFields & { hostRef?: string })[]): PaletteFields {
  const map = new Map<string, ResolvedFields>();
  for (const element of elements) {
    if (!element.hostRef) continue;
    // A `paletteConfig` prop reaches the first render before it is validated.
    const valid = FIELD_LISTS.every((l) => element[l] === undefined || checkFieldList(element[l], l).length === 0);
    if (valid && (element.inputs?.length || element.outputs?.length)) {
      map.set(element.hostRef, resolve(element));
    }
  }
  return map;
}

export function checkOwner(id: string, owner: FieldOwner | undefined): CommandError | null {
  if (!owner) return { code: 'not_found', message: `No element with id "${id}".` };
  if (!supportsFields(owner.type)) {
    return { code: 'invalid_type', message: `"${id}" is not a task, call activity or sub-process, so it has no fields.` };
  }
  return null;
}

function checkShape(value: unknown, subject: string): string | null {
  if (!isFieldObject(value)) return `${subject} must be an object with "inputs" or "outputs".`;
  const unknown = Object.keys(value).find((key) => !(FIELD_LISTS as readonly string[]).includes(key));
  return unknown === undefined ? null : `${subject} has an unknown key "${unknown}".`;
}

export function checkElementFields(id: string, owner: FieldOwner | undefined, fields: unknown): CommandError | null {
  const ownerError = checkOwner(id, owner);
  if (ownerError || fields === null) return ownerError;
  let message = checkShape(fields, 'Fields');
  if (!message) {
    for (const list of FIELD_LISTS) {
      const value = (fields as Record<string, unknown>)[list];
      const problem = value === undefined ? undefined : checkFieldList(value, list)[0];
      if (problem) {
        message = `${problem.path}: ${problem.message}`;
        break;
      }
    }
  }
  return message ? { code: 'invalid_fields', message } : null;
}

export function checkFieldErrors(id: string, owner: FieldOwner | undefined, errors: unknown): CommandError | null {
  const ownerError = checkOwner(id, owner);
  if (ownerError) return ownerError;
  let message = checkShape(errors, 'Field errors');
  if (!message) {
    for (const list of FIELD_LISTS) {
      const value = (errors as Record<string, unknown>)[list];
      if (value === undefined) continue;
      if (!isFieldObject(value) || Object.values(value).some((m) => typeof m !== 'string' || m.trim() === '')) {
        message = `${list}: field errors must map field names to non-empty messages.`;
        break;
      }
    }
  }
  return message ? { code: 'invalid_errors', message } : null;
}

const keyOf = (entry: Entry | undefined) =>
  JSON.stringify([entry?.fields ?? null, entry?.errors ? FIELD_LISTS.map((l) => [...entry.errors![l]]) : null]);

function withEntry(state: HostFields, id: string, patch: Entry): HostFields {
  const current = state.active.get(id);
  const next = { ...current, ...patch };
  if (keyOf(current) === keyOf(next)) return state;
  const active = new Map(state.active);
  if (!next.fields && !next.errors) active.delete(id);
  else active.set(id, next);
  return { ...state, active };
}

export function withElementFields(state: HostFields, id: string, fields: ElementFields | null): HostFields {
  return withEntry(state, id, { fields: fields ? resolve(fields) : undefined });
}

export function withFieldErrors(
  state: HostFields,
  id: string,
  errors: Partial<Record<FieldList, Record<string, string>>>,
): HostFields {
  const resolved = {
    inputs: new Map(Object.entries(errors.inputs ?? {})),
    outputs: new Map(Object.entries(errors.outputs ?? {})),
  };
  const empty = resolved.inputs.size === 0 && resolved.outputs.size === 0;
  return withEntry(state, id, { errors: empty ? undefined : resolved });
}

export function followHostFields(state: HostFields, events: readonly CanvasEvent[]): HostFields {
  if (state.active.size === 0 && state.removed.size === 0) return state;
  const active = new Map(state.active);
  const removed = new Map(state.removed);
  let changed = false;
  for (const event of events) {
    if (event.type === 'element.idChanged') {
      const entry = active.get(event.detail.oldId);
      if (!entry) continue;
      active.delete(event.detail.oldId);
      active.set(event.detail.newId, entry);
      changed = true;
    } else if (event.type === 'element.removed') {
      const id = event.detail.element.id;
      const entry = active.get(id);
      if (!entry) continue;
      active.delete(id);
      removed.set(id, entry);
      changed = true;
    } else if (event.type === 'element.added') {
      const id = event.detail.element.id;
      const entry = removed.get(id);
      if (!entry) continue;
      removed.delete(id);
      if (event.cause === 'undo' || event.cause === 'redo') active.set(id, entry);
      changed = true;
    }
  }
  return changed ? { active, removed } : state;
}

/** The fields an element shows, with their errors. Undefined when it has none. */
export function fieldsOf(owner: FieldOwner, palette: PaletteFields, state: HostFields): ShownFields | undefined {
  if (!supportsFields(owner.type)) return undefined;
  const entry = state.active.get(owner.id);
  const hostRef = owner.data.hostRef;
  const fields = entry?.fields ?? (hostRef ? palette.get(hostRef) : undefined);
  if (!fields || fields.inputs.length + fields.outputs.length === 0) return undefined;
  const show = (list: FieldList): ShownField[] =>
    fields[list].map((field) => {
      const error = entry?.errors?.[list].get(field.name);
      return error === undefined ? field : { ...field, error };
    });
  return { inputs: show('inputs'), outputs: show('outputs') };
}

export function fieldViolations(
  owners: readonly FieldOwner[],
  palette: PaletteFields,
  state: HostFields,
): ValidationViolation[] {
  if (state.active.size === 0) return [];
  return owners.flatMap((owner) => {
    if (!state.active.get(owner.id)?.errors) return [];
    const fields = fieldsOf(owner, palette, state);
    if (!fields) return [];
    return FIELD_LISTS.flatMap((list) =>
      fields[list].flatMap(({ name, error }) =>
        error === undefined
          ? []
          : [{ elementId: owner.id, ruleId: 'host' as const, message: error, field: { direction: directionOf(list), name } }],
      ),
    );
  });
}
