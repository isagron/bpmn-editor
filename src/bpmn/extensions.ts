import type { ModdleElement } from './converters';

/**
 * The editor's default XML namespace for attributes that BPMN does not define. It is written
 * into exported files, so it must stay stable once files exist.
 */
export const BPE_NAMESPACE = 'https://bpmn-editor.dev/schema/1.0';
export const BPE_PREFIX = 'bpe';
const HOST_REF_ATTRIBUTE = 'hostRef';
const TASK_TYPE_ATTRIBUTE = 'taskType';

/** The XML namespace of the attributes BPMN does not define: `hostRef` and `taskType`. */
export interface ExtensionNamespace {
  /** Absolute URI, for example `https://example.com/bpmn` or `urn:example:bpmn`. */
  uri: string;
  /** Prefix written on export. Defaults to `bpe`. Import finds the attributes by URI. */
  prefix?: string;
}

export type ResolvedExtensionNamespace = Required<ExtensionNamespace>;

/** Prefixes and namespaces of the BPMN document itself. */
const RESERVED_PREFIXES = new Set(['bpmn', 'bpmn2', 'bpmndi', 'dc', 'di', 'xsi', 'xsd', 'xs', 'tns']);
const RESERVED_URIS = new Set([
  'http://www.omg.org/spec/BPMN/20100524/MODEL',
  'http://www.omg.org/spec/BPMN/20100524/DI',
  'http://www.omg.org/spec/DD/20100524/DC',
  'http://www.omg.org/spec/DD/20100524/DI',
  'http://www.w3.org/2001/XMLSchema-instance',
  'http://www.w3.org/2001/XMLSchema',
  'http://www.w3.org/XML/1998/namespace',
  'http://www.w3.org/2000/xmlns/',
]);

/** Fills in the defaults. Throws when the configuration cannot be written as valid BPMN. */
export function resolveExtensionNamespace(config?: ExtensionNamespace | null): ResolvedExtensionNamespace {
  if (config === undefined || config === null) return { uri: BPE_NAMESPACE, prefix: BPE_PREFIX };
  const fail = (message: string): never => {
    throw new Error(`Invalid extension namespace: ${message}`);
  };
  if (typeof config !== 'object' || Array.isArray(config)) fail('expected an object with "uri" and an optional "prefix".');
  for (const key of Object.keys(config)) {
    if (key !== 'uri' && key !== 'prefix') fail(`unknown setting "${key}".`);
  }
  const { uri, prefix = BPE_PREFIX } = config;
  // bpmn-moddle writes the value unescaped, so characters that need escaping are refused.
  if (typeof uri !== 'string' || !/^[A-Za-z][A-Za-z0-9+.-]*:[^\s"<>&']+$/.test(uri)) {
    fail('"uri" must be an absolute URI such as "https://example.com/bpmn", without spaces, quotes, "&", "<" or ">".');
  }
  if (RESERVED_URIS.has(uri)) fail(`"${uri}" is reserved for BPMN or XML.`);
  if (typeof prefix !== 'string' || !/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(prefix)) {
    fail('"prefix" must start with a letter or "_" and contain only letters, digits, "_", "." and "-".');
  }
  if (/^xml/i.test(prefix) || RESERVED_PREFIXES.has(prefix)) fail(`prefix "${prefix}" is reserved for BPMN or XML.`);
  return { uri, prefix };
}

/** Moddle elements expose `$attrs` through a getter, so the object is filled in, never replaced. */
function attrsOf(element: ModdleElement): Record<string, unknown> {
  if (!element.$attrs) {
    Object.defineProperty(element, '$attrs', { value: {}, enumerable: false });
  }
  return element.$attrs;
}

/** Declares the extension namespace on `bpmn:definitions`. */
export function declareEditorNamespace(definitions: ModdleElement, { uri, prefix }: ResolvedExtensionNamespace): void {
  attrsOf(definitions)[`xmlns:${prefix}`] = uri;
}

export function writeHostRef(element: ModdleElement, hostRef: string, prefix = BPE_PREFIX): void {
  attrsOf(element)[`${prefix}:${HOST_REF_ATTRIBUTE}`] = hostRef;
}

/** Marks a BPMN element as an editor type that BPMN does not define, such as an external task. */
export function writeTaskType(element: ModdleElement, taskType: string, prefix = BPE_PREFIX): void {
  attrsOf(element)[`${prefix}:${TASK_TYPE_ATTRIBUTE}`] = taskType;
}

/**
 * The prefixes a document uses for the extension namespace. Another tool may have written the
 * file with a different prefix, so they are looked up by namespace URI rather than assumed.
 * The default namespace follows a custom one, so files exported before it was set still load.
 */
export function findEditorPrefixes(definitions: ModdleElement, uri = BPE_NAMESPACE): string[] {
  const attrs = Object.entries<unknown>(definitions.$attrs ?? {});
  return [...new Set([uri, BPE_NAMESPACE])].flatMap((wanted) =>
    attrs.filter(([name, value]) => value === wanted && name.startsWith('xmlns:')).map(([name]) => name.slice('xmlns:'.length)),
  );
}

function readAttribute(element: ModdleElement, prefixes: readonly string[], name: string): string | undefined {
  for (const prefix of prefixes) {
    const value = element.$attrs?.[`${prefix}:${name}`];
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return undefined;
}

export function readHostRef(element: ModdleElement, prefixes: readonly string[]): string | undefined {
  return readAttribute(element, prefixes, HOST_REF_ATTRIBUTE);
}

export function readTaskType(element: ModdleElement, prefixes: readonly string[]): string | undefined {
  return readAttribute(element, prefixes, TASK_TYPE_ATTRIBUTE);
}
