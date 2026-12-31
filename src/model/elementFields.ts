import type { BpmnNodeType } from './types';

/** One root-level input or output of an element, defined by the host. */
export interface ElementField {
  /** Unique among the inputs, or among the outputs, of one element. */
  name: string;
  /** Display text for the field's type, for example `string` or `UserDetails`. */
  type?: string;
}

export interface ElementFields {
  inputs?: ElementField[];
  outputs?: ElementField[];
}

export type FieldDirection = 'input' | 'output';

/** Identifies one field of an element. */
export interface FieldRef {
  direction: FieldDirection;
  name: string;
}

/** Messages for invalid fields, keyed by field name. */
export interface FieldErrors {
  inputs?: Record<string, string>;
  outputs?: Record<string, string>;
}

/** An output of another element that an input takes its value from. */
export interface FieldLink {
  elementId: string;
  /** Name of the output. */
  output: string;
}

/** The outputs each input of one element depends on, keyed by input name. */
export type FieldLinks = Record<string, FieldLink[]>;

const FIELD_TYPES: ReadonlySet<string> = new Set<BpmnNodeType>([
  'serviceTask',
  'externalTask',
  'callActivity',
  'userTask',
  'subProcess',
]);

export function supportsFields(type: string | undefined): boolean {
  return type !== undefined && FIELD_TYPES.has(type);
}

export const FIELD_LISTS = ['inputs', 'outputs'] as const;
export type FieldList = (typeof FIELD_LISTS)[number];

export const directionOf = (list: FieldList): FieldDirection => (list === 'inputs' ? 'input' : 'output');

export function isFieldObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

export interface FieldProblem {
  path: string;
  message: string;
}

/** Problems in one list of fields. `path` prefixes each problem's path. */
export function checkFieldList(value: unknown, path: string): FieldProblem[] {
  if (!Array.isArray(value)) return [{ path, message: 'must be an array of fields.' }];
  const problems: FieldProblem[] = [];
  const seen = new Set<string>();
  value.forEach((field: unknown, index) => {
    const at = `${path}[${index}]`;
    if (!isFieldObject(field)) {
      problems.push({ path: at, message: 'a field must be an object with a "name".' });
      return;
    }
    if (!isText(field.name)) problems.push({ path: `${at}.name`, message: 'name must be a non-empty string.' });
    else if (seen.has(field.name)) problems.push({ path: `${at}.name`, message: `name "${field.name}" is used twice.` });
    else seen.add(field.name);
    if (field.type !== undefined && !isText(field.type)) {
      problems.push({ path: `${at}.type`, message: 'type must be a non-empty string.' });
    }
  });
  return problems;
}

/** A copy that holds only names and types. */
export function copyFields(fields: readonly ElementField[] | undefined): ElementField[] {
  return (fields ?? []).map(({ name, type }) => (type === undefined ? { name } : { name, type }));
}
