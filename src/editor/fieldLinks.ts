import type { CanvasEvent } from '@/events';
import { isFieldObject, type ElementFields, type FieldLink, type FieldLinks, type FieldList, type FieldRef } from '@/model';
import type { CommandError } from './commandTypes';
import { checkOwner, type FieldOwner } from './elementFields';
import { followAttachments, type HostAttachments } from './hostAttachments';

/** Sources by input name. Every list has at least one source. */
type ResolvedLinks = ReadonlyMap<string, readonly FieldLink[]>;

/** Links of each element's inputs. Same lifecycle as host errors. */
export type HostLinks = HostAttachments<ResolvedLinks>;

export const NO_HOST_LINKS: HostLinks = { active: new Map(), removed: new Map() };

/** The other end of a link, as the field list shows it. */
export interface LinkedField {
  elementId: string;
  /** Name of the element, or its id when it has none. */
  elementName: string;
  field: string;
}

interface LinkOwner extends FieldOwner {
  data: { hostRef?: string; name?: string; fields?: ElementFields };
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const sameLink = (a: FieldLink, b: FieldLink) => a.elementId === b.elementId && a.output === b.output;
const invalid = (message: string): CommandError => ({ code: 'invalid_links', message });

export function checkFieldLinks(id: string, owners: readonly LinkOwner[], links: unknown): CommandError | null {
  const byId = new Map(owners.map((o) => [o.id, o]));
  const ownerError = checkOwner(id, byId.get(id));
  if (ownerError) return ownerError;
  if (!isFieldObject(links)) return invalid('Field links must map input names to arrays of links.');
  for (const [input, list] of Object.entries(links)) {
    if (!isText(input)) return invalid('Field links need non-empty input names.');
    if (!Array.isArray(list)) return invalid(`${input}: links must be an array.`);
    for (const link of list as unknown[]) {
      if (!isFieldObject(link) || !isText(link.elementId) || !isText(link.output)) {
        return invalid(`${input}: a link needs an "elementId" and an "output".`);
      }
      if (link.elementId === id) return invalid(`${input}: an input cannot link to an output of its own element.`);
      const sourceError = checkOwner(link.elementId, byId.get(link.elementId));
      if (sourceError) return sourceError;
    }
  }
  return null;
}

const keyOf = (links: ResolvedLinks | undefined) => JSON.stringify(links ? [...links] : []);

/** Replaces the links of one element's inputs. */
export function withFieldLinks(state: HostLinks, id: string, links: FieldLinks): HostLinks {
  const next = new Map<string, FieldLink[]>();
  for (const [input, list] of Object.entries(links)) {
    const unique: FieldLink[] = [];
    for (const { elementId, output } of list) {
      if (!unique.some((l) => sameLink(l, { elementId, output }))) unique.push({ elementId, output });
    }
    if (unique.length > 0) next.set(input, unique);
  }
  if (keyOf(state.active.get(id)) === keyOf(next)) return state;
  const active = new Map(state.active);
  if (next.size > 0) active.set(id, next);
  else active.delete(id);
  return { ...state, active };
}

/** Rewrites the sources of every link. Returning null drops a link. */
function mapSources(
  entries: ReadonlyMap<string, ResolvedLinks>,
  source: string,
  change: (link: FieldLink) => FieldLink | null,
): ReadonlyMap<string, ResolvedLinks> {
  let result: Map<string, ResolvedLinks> | null = null;
  for (const [id, links] of entries) {
    if (![...links.values()].some((list) => list.some((l) => l.elementId === source))) continue;
    const next = new Map<string, readonly FieldLink[]>();
    for (const [input, list] of links) {
      const kept = list.flatMap((l) => (l.elementId === source ? (change(l) ?? []) : [l]));
      if (kept.length > 0) next.set(input, kept);
    }
    result ??= new Map(entries);
    if (next.size > 0) result.set(id, next);
    else result.delete(id);
  }
  return result ?? entries;
}

/** Keeps both ends of every link on their elements. */
export function followFieldLinks(state: HostLinks, events: readonly CanvasEvent[]): HostLinks {
  const followed = followAttachments(state, events);
  if (followed.active.size === 0 && followed.removed.size === 0) return followed;
  let { active, removed } = followed;
  const rewrite = (source: string, change: (link: FieldLink) => FieldLink | null) => {
    active = mapSources(active, source, change);
    removed = mapSources(removed, source, change);
  };
  for (const event of events) {
    if (event.type === 'element.idChanged') {
      rewrite(event.detail.oldId, (l) => ({ ...l, elementId: event.detail.newId }));
    } else if (event.type === 'element.added' && event.cause !== 'undo' && event.cause !== 'redo') {
      // Links are only accepted for existing elements, so this id belonged to a removed one.
      rewrite(event.detail.element.id, () => null);
    }
  }
  return active === followed.active && removed === followed.removed ? followed : { active, removed };
}

const has = (owner: LinkOwner | undefined, list: FieldList, name: string): owner is LinkOwner =>
  owner?.data.fields?.[list]?.some((f) => f.name === name) ?? false;

const end = (owner: LinkOwner, field: string): LinkedField => ({
  elementId: owner.id,
  elementName: owner.data.name?.trim() || owner.id,
  field,
});

/** The sources of an input, or the inputs that use an output. Links with a missing end are left out. */
export function linkedFields(state: HostLinks, owners: readonly LinkOwner[], id: string, field: FieldRef): LinkedField[] {
  if (state.active.size === 0) return [];
  const byId = new Map(owners.map((o) => [o.id, o]));
  const owner = byId.get(id);
  if (field.direction === 'input') {
    if (!has(owner, 'inputs', field.name)) return [];
    return (state.active.get(id)?.get(field.name) ?? []).flatMap((l) => {
      const source = byId.get(l.elementId);
      return has(source, 'outputs', l.output) ? [end(source, l.output)] : [];
    });
  }
  if (!has(owner, 'outputs', field.name)) return [];
  return owners.flatMap((target) =>
    [...(state.active.get(target.id) ?? [])].flatMap(([input, list]) =>
      list.some((l) => sameLink(l, { elementId: id, output: field.name })) && has(target, 'inputs', input)
        ? [end(target, input)]
        : [],
    ),
  );
}
