import { hasGatewayMode, type GatewayMode } from './gatewayMode';
import { NODE_TYPE_REGISTRY } from './registry';
import type { BpmnNodeType } from './types';

/** A limit on a count. Omitted values keep their default, and `max: null` is unlimited. */
export interface CountLimit {
  min?: number;
  max?: number | null;
}

export interface FlowRules extends CountLimit {
  /** Types allowed at the other end. Omitted allows all types, except out of an event-based gateway. */
  allowedTypes?: BpmnNodeType[];
  /** Types refused at the other end. Wins over `allowedTypes`. */
  blockedTypes?: BpmnNodeType[];
}

export interface TypeRules {
  incoming?: FlowRules;
  outgoing?: FlowRules;
  nameRequired?: boolean;
}

export interface GatewayRules {
  fork?: TypeRules;
  join?: TypeRules;
}

export interface ElementCountLimit extends CountLimit {
  /** `top` counts the top level only. `all` includes elements inside sub-processes. */
  scope?: 'top' | 'all';
}

export interface WorkflowRules {
  count?: Partial<Record<BpmnNodeType, ElementCountLimit>>;
  subProcessCount?: Partial<Record<BpmnNodeType, CountLimit>>;
  maxElements?: number | null;
  reachableFromStart?: boolean;
  reachesEnd?: boolean;
  allowLoops?: boolean;
  nameRequired?: boolean;
}

export type ModedGatewayType = 'inclusiveGateway' | 'parallelGateway';

export type TypesRules = {
  [T in BpmnNodeType]?: T extends ModedGatewayType ? GatewayRules : TypeRules;
};

/** Validation configuration from the host. Every omitted rule keeps its default. */
export interface ValidationConfig {
  types?: TypesRules;
  workflow?: WorkflowRules;
}

export interface ValidationConfigError {
  path: string;
  message: string;
}

export interface ResolvedLimit {
  min: number;
  max: number | null;
}

export interface ResolvedFlowRules extends ResolvedLimit {
  allowedTypes: ReadonlySet<BpmnNodeType> | null;
  blockedTypes: ReadonlySet<BpmnNodeType>;
}

export interface ResolvedTypeRules {
  incoming: ResolvedFlowRules;
  outgoing: ResolvedFlowRules;
  nameRequired: boolean;
}

export interface ResolvedValidationConfig {
  types: Record<BpmnNodeType, ResolvedTypeRules>;
  gateways: Record<ModedGatewayType, Record<GatewayMode, ResolvedTypeRules>>;
  workflow: {
    count: { type: BpmnNodeType; limit: ResolvedLimit; scope: 'top' | 'all' }[];
    subProcessCount: { type: BpmnNodeType; limit: ResolvedLimit }[];
    maxElements: number | null;
    reachableFromStart: boolean;
    reachesEnd: boolean;
    allowLoops: boolean;
    nameRequired: boolean;
  };
}

export type ValidationConfigResult =
  | { ok: true; config: ValidationConfig; resolved: ResolvedValidationConfig }
  | { ok: false; errors: ValidationConfigError[] };

/** Default limit. `floor` is a built-in minimum, and `fixed` cannot change at all. */
interface LimitDefault extends ResolvedLimit {
  floor?: number;
  fixed?: boolean;
}

const NONE: LimitDefault = { min: 0, max: null };
const fixed = (n: number): LimitDefault => ({ min: n, max: n, fixed: true });
const atLeast = (n: number): LimitDefault => ({ min: n, max: null, floor: n });

type Direction = 'incoming' | 'outgoing';

export function defaultFlowLimit(type: BpmnNodeType, direction: Direction, mode?: GatewayMode): LimitDefault {
  if (mode === 'fork') return direction === 'outgoing' ? atLeast(2) : NONE;
  if (mode === 'join') return direction === 'outgoing' ? fixed(1) : atLeast(2);
  if (type === 'startEvent') return direction === 'incoming' ? fixed(0) : { min: 0, max: 1 };
  if (type === 'endEvent') return direction === 'outgoing' ? fixed(0) : NONE;
  if (type === 'exclusiveGateway' && direction === 'outgoing') return { min: 2, max: 2 };
  if (type === 'eventBasedGateway' && direction === 'outgoing') return { min: 2, max: null };
  return NONE;
}

/** An event-based gateway waits for intermediate catch events. Null allows every type. */
function defaultAllowedTypes(type: BpmnNodeType, direction: Direction): ReadonlySet<BpmnNodeType> | null {
  if (type === 'eventBasedGateway' && direction === 'outgoing') {
    return new Set<BpmnNodeType>(['timerEvent', 'scheduleEvent', 'messageEvent']);
  }
  return null;
}

/** Whether the rules accept `other` at the other end of a flow. */
export function allowsFlowType(rules: ResolvedFlowRules, other: BpmnNodeType): boolean {
  return !rules.blockedTypes.has(other) && (rules.allowedTypes === null || rules.allowedTypes.has(other));
}

function defaultSubProcessCount(type: BpmnNodeType): LimitDefault {
  if (type === 'startEvent') return fixed(1);
  if (type === 'endEvent') return atLeast(1);
  return NONE;
}

const TYPES = Object.keys(NODE_TYPE_REGISTRY) as BpmnNodeType[];
const isType = (value: unknown): value is BpmnNodeType =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(NODE_TYPE_REGISTRY, value);

type Obj = Record<string, unknown>;

const join = (path: string, key: string) => (path ? `${path}.${key}` : key);

class Reader {
  errors: ValidationConfigError[] = [];

  fail(path: string, message: string) {
    this.errors.push({ path, message });
  }

  object(value: unknown, path: string, keys?: readonly string[]): Obj {
    if (value === undefined) return {};
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      this.fail(path, 'Must be an object.');
      return {};
    }
    if (keys) {
      for (const key of Object.keys(value)) {
        if (!keys.includes(key)) this.fail(join(path, key), `Unknown setting "${key}".`);
      }
    }
    return value as Obj;
  }

  byType(value: unknown, path: string): [BpmnNodeType, unknown, string][] {
    const out: [BpmnNodeType, unknown, string][] = [];
    for (const [key, entry] of Object.entries(this.object(value, path))) {
      if (isType(key)) out.push([key, entry, join(path, key)]);
      else this.fail(join(path, key), `Unknown element type "${key}".`);
    }
    return out;
  }

  bool(obj: Obj, key: string, path: string, fallback: boolean): boolean {
    const value = obj[key];
    if (value === undefined) return fallback;
    if (typeof value === 'boolean') return value;
    this.fail(join(path, key), 'Must be true or false.');
    return fallback;
  }

  count(value: unknown, path: string): number | undefined {
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value;
    this.fail(path, 'Must be a whole number, 0 or greater.');
    return undefined;
  }

  max(obj: Obj, key: string, path: string, fallback: number | null): number | null {
    const value = obj[key];
    if (value === undefined) return fallback;
    if (value === null) return null;
    return this.count(value, join(path, key)) ?? fallback;
  }

  limit(obj: Obj, path: string, base: LimitDefault): ResolvedLimit {
    const before = this.errors.length;
    const min = obj.min === undefined ? base.min : (this.count(obj.min, join(path, 'min')) ?? base.min);
    const max = this.max(obj, 'max', path, base.max);
    if (this.errors.length > before) return { min: base.min, max: base.max };
    if (base.fixed) {
      if (min !== base.min) this.fail(join(path, 'min'), `This limit is fixed at ${base.min}.`);
      if (max !== base.max) this.fail(join(path, 'max'), `This limit is fixed at ${base.max}.`);
    } else if (base.floor !== undefined && min < base.floor) {
      this.fail(join(path, 'min'), `A built-in rule requires at least ${base.floor}.`);
    } else if (max !== null && min > max) {
      this.fail(path, `The minimum ${min} is greater than the maximum ${max}.`);
    }
    return { min, max };
  }

  types(value: unknown, path: string): Set<BpmnNodeType> {
    const out = new Set<BpmnNodeType>();
    if (!Array.isArray(value)) {
      this.fail(path, 'Must be an array of element types.');
      return out;
    }
    value.forEach((entry, i) => {
      if (isType(entry)) out.add(entry);
      else this.fail(`${path}[${i}]`, `Unknown element type "${String(entry)}".`);
    });
    return out;
  }

  flow(value: unknown, path: string, base: LimitDefault, allowed: ReadonlySet<BpmnNodeType> | null): ResolvedFlowRules {
    const obj = this.object(value, path, ['min', 'max', 'allowedTypes', 'blockedTypes']);
    return {
      ...this.limit(obj, path, base),
      allowedTypes: obj.allowedTypes === undefined ? allowed : this.types(obj.allowedTypes, join(path, 'allowedTypes')),
      blockedTypes: obj.blockedTypes === undefined ? new Set() : this.types(obj.blockedTypes, join(path, 'blockedTypes')),
    };
  }

  rules(value: unknown, path: string, type: BpmnNodeType, mode?: GatewayMode): ResolvedTypeRules {
    const obj = this.object(value, path, ['incoming', 'outgoing', 'nameRequired']);
    return {
      incoming: this.flow(obj.incoming, join(path, 'incoming'), defaultFlowLimit(type, 'incoming', mode), defaultAllowedTypes(type, 'incoming')),
      outgoing: this.flow(obj.outgoing, join(path, 'outgoing'), defaultFlowLimit(type, 'outgoing', mode), defaultAllowedTypes(type, 'outgoing')),
      nameRequired: this.bool(obj, 'nameRequired', path, false),
    };
  }

  read(input: unknown): ResolvedValidationConfig {
    const root = this.object(input, '', ['types', 'workflow']);
    const given = new Map(this.byType(root.types, 'types').map(([type, entry]) => [type, entry]));

    const types = {} as Record<BpmnNodeType, ResolvedTypeRules>;
    const gateways = {} as ResolvedValidationConfig['gateways'];
    for (const type of TYPES) {
      const path = `types.${type}`;
      if (hasGatewayMode(type)) {
        const obj = this.object(given.get(type), path, ['fork', 'join']);
        gateways[type as ModedGatewayType] = {
          fork: this.rules(obj.fork, `${path}.fork`, type, 'fork'),
          join: this.rules(obj.join, `${path}.join`, type, 'join'),
        };
        types[type] = this.rules(undefined, path, type);
      } else {
        types[type] = this.rules(given.get(type), path, type);
      }
    }

    const w = 'workflow';
    const obj = this.object(root.workflow, w, [
      'count', 'subProcessCount', 'maxElements', 'reachableFromStart', 'reachesEnd', 'allowLoops', 'nameRequired',
    ]);
    const count = this.byType(obj.count, 'workflow.count').map(([type, entry, path]) => {
      const o = this.object(entry, path, ['min', 'max', 'scope']);
      const scope = o.scope ?? 'top';
      if (scope !== 'top' && scope !== 'all') this.fail(`${path}.scope`, 'Must be "top" or "all".');
      return { type, limit: this.limit(o, path, NONE), scope: (scope === 'all' ? 'all' : 'top') as 'top' | 'all' };
    });
    const subCounts = new Map<BpmnNodeType, ResolvedLimit>();
    for (const type of ['startEvent', 'endEvent'] as const) {
      const { min, max } = defaultSubProcessCount(type);
      subCounts.set(type, { min, max });
    }
    for (const [type, entry, path] of this.byType(obj.subProcessCount, 'workflow.subProcessCount')) {
      subCounts.set(type, this.limit(this.object(entry, path, ['min', 'max']), path, defaultSubProcessCount(type)));
    }

    return {
      types,
      gateways,
      workflow: {
        count,
        subProcessCount: [...subCounts].map(([type, limit]) => ({ type, limit })),
        maxElements: this.max(obj, 'maxElements', w, null),
        reachableFromStart: this.bool(obj, 'reachableFromStart', w, false),
        reachesEnd: this.bool(obj, 'reachesEnd', w, false),
        allowLoops: this.bool(obj, 'allowLoops', w, true),
        nameRequired: this.bool(obj, 'nameRequired', w, false),
      },
    };
  }
}

/** Checks a configuration, given as an object or a JSON string. Null or undefined gives the defaults. */
export function validateValidationConfig(input: unknown): ValidationConfigResult {
  let value = input ?? {};
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch (err) {
      return { ok: false, errors: [{ path: '', message: `Invalid JSON: ${(err as Error).message}` }] };
    }
  }
  const reader = new Reader();
  const resolved = reader.read(value);
  if (reader.errors.length > 0) return { ok: false, errors: reader.errors };
  return { ok: true, config: structuredClone(value) as ValidationConfig, resolved };
}

export const DEFAULT_VALIDATION_CONFIG: ResolvedValidationConfig = new Reader().read({});
