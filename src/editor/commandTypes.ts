import type { BpmnNodeType } from '@/model';

/** Results and inputs of the commands on the editor handle. */

export type CommandErrorCode =
  | 'not_found'
  | 'duplicate_id'
  | 'invalid_id'
  | 'type_locked'
  | 'invalid_type'
  | 'invalid_property'
  | 'not_cloneable'
  | 'invalid_xml'
  | 'invalid_errors'
  | 'invalid_fields'
  | 'invalid_actions'
  | 'unknown_state'
  | 'invalid_links'
  | 'invalid_execution'
  | 'read_only';

export interface CommandError {
  code: CommandErrorCode;
  message: string;
}

export type CommandResult = { ok: true } | { ok: false; error: CommandError };

export interface ElementPatch {
  id?: string;
  name?: string;
  type?: BpmnNodeType;
  /** Merged into the current properties. A key set to `undefined` is removed. */
  properties?: Record<string, unknown>;
}

export interface ConnectionPatch {
  id?: string;
  name?: string;
  conditionExpression?: string;
  isDefault?: boolean;
}

export interface ProcessPatch {
  id?: string;
  name?: string;
  isExecutable?: boolean;
  targetNamespace?: string;
}
