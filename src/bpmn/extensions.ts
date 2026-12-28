import type { ModdleElement } from './converters';

/**
 * The editor's XML namespace for attributes that BPMN does not define. It is written into every
 * exported file, so it must stay stable once files exist.
 */
export const BPE_NAMESPACE = 'https://bpmn-editor.dev/schema/1.0';
export const BPE_PREFIX = 'bpe';
const HOST_REF_ATTRIBUTE = 'hostRef';

/** Moddle elements expose `$attrs` through a getter, so the object is filled in, never replaced. */
function attrsOf(element: ModdleElement): Record<string, unknown> {
  if (!element.$attrs) {
    Object.defineProperty(element, '$attrs', { value: {}, enumerable: false });
  }
  return element.$attrs;
}

/** Declares the editor namespace on `bpmn:definitions`. */
export function declareEditorNamespace(definitions: ModdleElement): void {
  attrsOf(definitions)[`xmlns:${BPE_PREFIX}`] = BPE_NAMESPACE;
}

export function writeHostRef(element: ModdleElement, hostRef: string): void {
  attrsOf(element)[`${BPE_PREFIX}:${HOST_REF_ATTRIBUTE}`] = hostRef;
}

/**
 * The prefix a document uses for the editor namespace. Another tool may have written the file
 * with a different prefix, so it is looked up by namespace URI rather than assumed.
 */
export function findEditorPrefix(definitions: ModdleElement): string | undefined {
  const attrs: Record<string, unknown> = definitions.$attrs ?? {};
  for (const [name, value] of Object.entries(attrs)) {
    if (value === BPE_NAMESPACE && name.startsWith('xmlns:')) {
      return name.slice('xmlns:'.length);
    }
  }
  return undefined;
}

export function readHostRef(element: ModdleElement, prefix: string | undefined): string | undefined {
  if (!prefix) return undefined;
  const value = element.$attrs?.[`${prefix}:${HOST_REF_ATTRIBUTE}`];
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}
