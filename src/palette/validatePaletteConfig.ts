import {
  EVENT_DEFINITION_KINDS,
  TASK_DEFINITION_KINDS,
  getConverterByBpmnType,
  type EventDefinitionKind,
  type TaskDefinitionKind,
} from '../bpmn/converters';
import { FIELD_LISTS, checkFieldList, supportsFields } from '../model/elementFields';
import { hasGatewayMode, isGatewayMode } from '../model/gatewayMode';
import { isCustomIconRef, customIconIdFromRef, isPaletteIconName } from './iconRegistry';
import { checkElementActions } from './elementActions';
import { isValidColorValue } from './colors';
import { checkCustomIconSvg, isValidCustomIconId } from './customIcons';
import { PALETTE_VERSION, type PaletteConfig } from './schema';

export interface PaletteValidationError {
  /** JSON path of the offending value, for example `categories[1].children[0].icon`. */
  path: string;
  message: string;
}

export interface PaletteValidationOptions {
  /** Ids of custom icons in the shared icon library (R3.5e). Any iterable of ids works. */
  customIconIds?: Iterable<string>;
}

export type PaletteValidationResult =
  | { ok: true; config: PaletteConfig; errors: [] }
  | { ok: false; config: null; errors: PaletteValidationError[] };

const ID_PATTERN = /^[A-Za-z0-9_-]+$/;

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Validates an unknown value (for example, parsed JSON) as a palette configuration.
 * Returns the typed config when valid, or every error found with its JSON path.
 */
export function validatePaletteConfig(
  input: unknown,
  options: PaletteValidationOptions = {},
): PaletteValidationResult {
  const errors: PaletteValidationError[] = [];
  const seenIds = new Map<string, string>();
  const seenHostRefs = new Map<string, string>();
  const customIconIds = new Set<string>(options.customIconIds ?? []);

  const addError = (path: string, message: string) => errors.push({ path, message });

  // Icons embedded in the document are known to it, so their references are valid.
  if (isRecord(input) && input.customIcons !== undefined) {
    if (!isRecord(input.customIcons)) {
      addError('customIcons', 'customIcons must be an object keyed by icon id.');
    } else {
      for (const [iconId, icon] of Object.entries(input.customIcons)) {
        const path = `customIcons.${iconId}`;
        if (!isValidCustomIconId(iconId)) {
          addError(path, `icon id "${iconId}" may only contain letters, digits, "_" and "-".`);
          continue;
        }
        if (!isRecord(icon) || typeof icon.svg !== 'string' || typeof icon.name !== 'string') {
          addError(path, 'an embedded icon needs a "name" and an "svg" string.');
          continue;
        }
        const check = checkCustomIconSvg(icon.svg);
        if (!check.ok) addError(`${path}.svg`, check.reason);
        customIconIds.add(iconId);
      }
    }
  }

  const checkId = (value: unknown, path: string) => {
    if (!isNonEmptyString(value)) {
      addError(`${path}`, 'id must be a non-empty string.');
      return;
    }
    if (!ID_PATTERN.test(value)) {
      addError(path, `id "${value}" may only contain letters, digits, "_" and "-".`);
    }
    const firstPath = seenIds.get(value);
    if (firstPath) {
      addError(path, `id "${value}" is already used at ${firstPath}.`);
    } else {
      seenIds.set(value, path);
    }
  };

  const checkIcon = (value: unknown, path: string) => {
    if (typeof value !== 'string' || value.length === 0) {
      addError(path, 'icon must be a Lucide icon name or "custom:<iconId>".');
      return;
    }
    if (isCustomIconRef(value)) {
      const iconId = customIconIdFromRef(value);
      if (!customIconIds.has(iconId)) {
        addError(path, `custom icon "${iconId}" does not exist in the icon library.`);
      }
      return;
    }
    if (!isPaletteIconName(value)) {
      addError(path, `icon "${value}" is not a known icon name.`);
    }
  };

  const checkColor = (value: unknown, path: string) => {
    if (value === undefined) return;
    if (typeof value !== 'string' || !isValidColorValue(value)) {
      addError(path, 'color must be a design token name (for example "node-service") or a hex value (for example "#4f46e5").');
    }
  };

  const checkLabel = (value: unknown, path: string) => {
    if (!isNonEmptyString(value)) {
      addError(path, 'label must be a non-empty string.');
    }
  };

  const validateNode = (node: unknown, path: string): void => {
    if (!isRecord(node)) {
      addError(path, 'node must be an object.');
      return;
    }

    const isFolder = 'children' in node;
    const isElement = 'bpmnType' in node;

    if (isFolder && isElement) {
      addError(path, 'a node cannot be both a folder (children) and an element (bpmnType).');
      return;
    }
    if (!isFolder && !isElement) {
      addError(path, 'a node must be a folder with "children" or an element with "bpmnType".');
      return;
    }

    checkId(node.id, `${path}.id`);
    checkLabel(node.label, `${path}.label`);
    checkColor(node.color, `${path}.color`);

    if (isFolder) {
      validateFolderBody(node, path);
      return;
    }

    const eventDefinition = node.eventDefinition;
    const taskDefinition = node.taskDefinition;
    const converter = isNonEmptyString(node.bpmnType)
      ? getConverterByBpmnType(
          node.bpmnType,
          eventDefinition as EventDefinitionKind | undefined,
          taskDefinition as TaskDefinitionKind | undefined,
        )
      : undefined;
    if (!isNonEmptyString(node.bpmnType)) {
      addError(`${path}.bpmnType`, 'bpmnType must be a non-empty string.');
    } else if (
      eventDefinition !== undefined &&
      !(EVENT_DEFINITION_KINDS as readonly unknown[]).includes(eventDefinition)
    ) {
      addError(`${path}.eventDefinition`, 'eventDefinition must be "timer", "schedule" or "message".');
    } else if (
      taskDefinition !== undefined &&
      !(TASK_DEFINITION_KINDS as readonly unknown[]).includes(taskDefinition)
    ) {
      addError(`${path}.taskDefinition`, 'taskDefinition must be "external".');
    } else if (!converter && taskDefinition !== undefined) {
      addError(`${path}.taskDefinition`, 'taskDefinition "external" applies only to bpmn:ServiceTask.');
    } else if (!converter) {
      addError(
        `${path}.bpmnType`,
        eventDefinition === undefined
          ? `"${node.bpmnType}" is not a supported BPMN element type.`
          : `"${node.bpmnType}" with eventDefinition "${String(eventDefinition)}" is not a supported element type.`,
      );
    }
    if (node.gatewayMode !== undefined) {
      if (!isGatewayMode(node.gatewayMode)) {
        addError(`${path}.gatewayMode`, 'gatewayMode must be "fork" or "join".');
      } else if (isNonEmptyString(node.bpmnType) && !hasGatewayMode(getConverterByBpmnType(node.bpmnType)?.nodeType)) {
        addError(`${path}.gatewayMode`, 'gatewayMode applies only to inclusive and parallel gateways.');
      }
    }
    checkIcon(node.icon, `${path}.icon`);
    if (node.defaultName !== undefined && typeof node.defaultName !== 'string') {
      addError(`${path}.defaultName`, 'defaultName must be a string.');
    }
    if (node.hostRef !== undefined) {
      checkHostRef(node.hostRef, `${path}.hostRef`);
    }
    for (const list of FIELD_LISTS) {
      if (node[list] === undefined) continue;
      const listPath = `${path}.${list}`;
      if (converter && !supportsFields(converter.nodeType)) {
        addError(listPath, `${list} apply only to tasks, call activities and sub-processes.`);
      } else if (node.hostRef === undefined) {
        addError(listPath, `${list} require a hostRef on the same element.`);
      }
      for (const problem of checkFieldList(node[list], listPath)) addError(problem.path, problem.message);
    }
    if (node.actions !== undefined) {
      const actionsPath = `${path}.actions`;
      if (node.hostRef === undefined) addError(actionsPath, 'actions require a hostRef on the same element.');
      errors.push(...checkElementActions(node.actions, actionsPath, customIconIds));
    }
  };

  const checkHostRef = (value: unknown, path: string) => {
    if (!isNonEmptyString(value)) {
      addError(path, 'hostRef must be a non-empty string.');
      return;
    }
    const firstPath = seenHostRefs.get(value);
    if (firstPath) {
      addError(path, `hostRef "${value}" is already used at ${firstPath}.`);
    } else {
      seenHostRefs.set(value, path);
    }
  };

  const validateFolderBody = (folder: Json, path: string) => {
    if (folder.icon !== undefined) {
      checkIcon(folder.icon, `${path}.icon`);
    }
    if (!Array.isArray(folder.children)) {
      addError(`${path}.children`, 'children must be an array.');
      return;
    }
    folder.children.forEach((child, index) => {
      validateNode(child, `${path}.children[${index}]`);
    });
  };

  if (!isRecord(input)) {
    addError('', 'The palette must be a JSON object.');
    return { ok: false, config: null, errors };
  }

  if (input.version !== PALETTE_VERSION) {
    addError('version', `version must be ${PALETTE_VERSION}.`);
  }

  if (!Array.isArray(input.categories)) {
    addError('categories', 'categories must be an array.');
    return { ok: false, config: null, errors };
  }

  input.categories.forEach((category, index) => {
    const path = `categories[${index}]`;
    if (isRecord(category) && !('children' in category)) {
      addError(path, 'root categories must be folders with "children".');
      return;
    }
    validateNode(category, path);
  });

  if (errors.length > 0) {
    return { ok: false, config: null, errors };
  }

  return { ok: true, config: input as unknown as PaletteConfig, errors: [] };
}

/** Parses palette JSON text, then validates it. Parse errors are reported at the root path. */
export function parsePaletteJson(text: string, options?: PaletteValidationOptions): PaletteValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'unknown error';
    return {
      ok: false,
      config: null,
      errors: [{ path: '', message: `The file is not valid JSON: ${reason}` }],
    };
  }
  return validatePaletteConfig(parsed, options);
}