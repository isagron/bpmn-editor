import { hasGatewayMode, resolveGatewayMode } from './gatewayMode';
import { findLoopMembers, reachableFrom } from './graphRules';
import { getNodeDescriptor } from './registry';
import type { BpmnDiagram, BpmnEdge, BpmnNode, BpmnNodeType } from './types';
import {
  DEFAULT_VALIDATION_CONFIG,
  defaultFlowLimit,
  type ModedGatewayType,
  type ResolvedFlowRules,
  type ResolvedLimit,
  type ResolvedValidationConfig,
} from './validationConfig';

export interface ConnectionValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * V9 and V10 come from Story 11 (R11.3), not from the Story 6 table: an inline sub-process
 * needs exactly one start event and at least one end event. V13 and later come from
 * `fsd/epic-validations.md`.
 */
export type ValidationRuleId =
  | 'V1'
  | 'V2'
  | 'V3'
  | 'V4'
  | 'V5'
  | 'V7'
  | 'V9'
  | 'V10'
  | 'V11'
  | 'V12'
  /** An exclusive gateway needs exactly one default flow. */
  | 'V13'
  /** A flow out of an exclusive gateway needs a condition or must be the default. */
  | 'V14'
  /** A fork needs at least two outgoing flows. */
  | 'V15'
  /** A join needs at least two incoming flows. */
  | 'V16'
  /** A join needs exactly one outgoing flow. */
  | 'V17'
  /** The gateway's mode is undetermined. */
  | 'V18'
  /** A flow connects an element to itself. */
  | 'V19'
  /** A flow crosses a sub-process boundary. */
  | 'V20'
  /** Configured number of incoming flows. */
  | 'V21'
  /** Configured number of outgoing flows. */
  | 'V22'
  /** The element needs a name. */
  | 'V23'
  /** A connection between types the configuration does not allow. */
  | 'V24'
  /** Configured number of elements of a type. */
  | 'V25'
  /** Configured number of elements of a type inside a sub-process. */
  | 'V26'
  /** Too many elements in the workflow. */
  | 'V27'
  /** Not reachable from a start event. */
  | 'V28'
  /** Cannot reach an end event. */
  | 'V29'
  /** Part of a loop. */
  | 'V30'
  /** The workflow needs a name. */
  | 'V31'
  /** An error the host attached to the element or the workflow. */
  | 'host';

export interface DiagramValidationOptions {
  /**
   * Host refs the current palette knows, with the node type each one creates. When given,
   * V11 reports an unknown host ref and V12 a node whose type differs from its palette entry.
   */
  knownHostRefs?: Map<string, BpmnNodeType>;
  /** Rules from the host. Defaults apply when omitted. */
  config?: ResolvedValidationConfig;
}

export interface ValidationViolation {
  /** Absent for an error of the whole workflow. */
  elementId?: string;
  ruleId: ValidationRuleId;
  message: string;
}

/**
 * Checks whether a new sequence flow from `sourceNode` to `targetNode` may be drawn.
 * Only connections without meaning in the flow are refused. Every other rule is reported
 * by `validateDiagram` after the flow is created.
 */
export function validateConnection(
  sourceNode: BpmnNode | undefined,
  targetNode: BpmnNode | undefined,
  _existingEdges: { source: string; target?: string }[] = [],
): ConnectionValidationResult {
  if (!sourceNode || !targetNode) {
    return { valid: false, reason: 'Source or target node does not exist.' };
  }

  if (sourceNode.id === targetNode.id) {
    return { valid: false, reason: 'Cannot connect an element to itself.' };
  }

  if ((sourceNode.parentId ?? null) !== (targetNode.parentId ?? null)) {
    return { valid: false, reason: 'Flows cannot cross a sub-process boundary.' };
  }

  const sourceDescriptor = getNodeDescriptor(sourceNode.type);
  const targetDescriptor = getNodeDescriptor(targetNode.type);

  if (!sourceDescriptor.allowOutgoing) {
    return {
      valid: false,
      reason: `${sourceDescriptor.label} cannot have outgoing sequence flows.`,
    };
  }

  if (!targetDescriptor.allowIncoming) {
    return {
      valid: false,
      reason: `${targetDescriptor.label} cannot have incoming sequence flows.`,
    };
  }

  return { valid: true };
}

const blank = (text: string | undefined) => !text || text.trim() === '';
const labelOf = (type: BpmnNodeType) => getNodeDescriptor(type).label;
const nameOf = (node: BpmnNode) => (blank(node.name) ? node.id : node.name);

function breaks(count: number, { min, max }: ResolvedLimit): boolean {
  return count < min || (max !== null && count > max);
}

function sameLimit(a: ResolvedLimit, b: ResolvedLimit): boolean {
  return a.min === b.min && a.max === b.max;
}

/** For example "exactly 2 outgoing flows". */
function describeLimit({ min, max }: ResolvedLimit, count: number, singular: string, plural: string): string {
  const noun = (n: number) => `${n} ${n === 1 ? singular : plural}`;
  if (max === min) return min === 0 ? `no ${plural}` : `exactly ${noun(min)}`;
  if (count < min) return `at least ${noun(min)}`;
  return `at most ${noun(max ?? 0)}`;
}

function allows(rules: ResolvedFlowRules, other: BpmnNodeType): boolean {
  return !rules.blockedTypes.has(other) && (rules.allowedTypes === null || rules.allowedTypes.has(other));
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/**
 * Checks a whole diagram and returns every violation. Rules that are enforced at creation
 * time are re-checked here, because imported files may break them.
 */
export function validateDiagram(
  diagram: BpmnDiagram,
  options: DiagramValidationOptions = {},
): ValidationViolation[] {
  const config = options.config ?? DEFAULT_VALIDATION_CONFIG;
  const violations: ValidationViolation[] = [];
  const report = (elementId: string | undefined, ruleId: ValidationRuleId, message: string) =>
    violations.push(elementId === undefined ? { ruleId, message } : { elementId, ruleId, message });

  const byId = new Map(diagram.nodes.map((n) => [n.id, n]));
  const incomingOf = new Map<string, BpmnEdge[]>();
  const outgoingOf = new Map<string, BpmnEdge[]>();
  const levels = new Map<string, BpmnNode[]>();
  for (const edge of diagram.edges) {
    push(outgoingOf, edge.source, edge);
    push(incomingOf, edge.target, edge);
  }

  for (const node of diagram.nodes) {
    push(levels, node.parentId ?? '', node);
    const inFlows = incomingOf.get(node.id) ?? [];
    const outFlows = outgoingOf.get(node.id) ?? [];
    const incoming = inFlows.length;
    const outgoing = outFlows.length;
    const label = labelOf(node.type);
    const add = (ruleId: ValidationRuleId, message: string) => report(node.id, ruleId, message);

    const moded = hasGatewayMode(node.type);
    const mode = moded ? resolveGatewayMode(node.properties, incoming, outgoing) : null;
    if (moded && !mode) {
      add('V18', `This ${label} needs another flow or an explicit fork or join mode.`);
    }
    const rules = mode ? config.gateways[node.type as ModedGatewayType][mode] : config.types[node.type];
    if (!rules) continue;
    const subject = mode ? `${label} ${mode}` : label;

    const checkFlows = (direction: 'incoming' | 'outgoing', count: number) => {
      const limit = rules[direction];
      if (!breaks(count, limit)) return;
      const isDefault = sameLimit(limit, defaultFlowLimit(node.type, direction, mode ?? undefined));
      const below = count < limit.min;
      if (isDefault && node.type === 'startEvent' && direction === 'incoming') {
        add('V1', 'A Start Event cannot have incoming flows.');
      } else if (isDefault && node.type === 'startEvent') {
        add('V2', `A Start Event can have only one outgoing flow (found ${count}).`);
      } else if (isDefault && node.type === 'endEvent' && direction === 'outgoing') {
        add('V3', 'An End Event cannot have outgoing flows.');
      } else if (isDefault && node.type === 'exclusiveGateway' && direction === 'outgoing') {
        add('V4', `A Decision must have exactly two outgoing flows (found ${count}).`);
      } else {
        const message = `${subject} needs ${describeLimit(limit, count, `${direction} flow`, `${direction} flows`)} (found ${count}).`;
        let ruleId: ValidationRuleId = direction === 'incoming' ? 'V21' : 'V22';
        if (mode === 'fork' && direction === 'outgoing' && below) ruleId = 'V15';
        if (mode === 'join') {
          if (direction === 'outgoing') ruleId = 'V17';
          else if (below) ruleId = 'V16';
        }
        add(ruleId, message);
      }
    };
    checkFlows('incoming', incoming);
    checkFlows('outgoing', outgoing);

    const defaults = outFlows.filter((e) => e.isDefault).length;
    if (node.type === 'inclusiveGateway' && mode === 'fork' && defaults !== 1) {
      add('V7', `A Multi Router fork must have exactly one default flow (found ${defaults}).`);
    }
    if (node.type === 'exclusiveGateway') {
      if (defaults !== 1) add('V13', `A Decision must have exactly one default flow (found ${defaults}).`);
      for (const flow of outFlows) {
        if (!flow.isDefault && blank(flow.conditionExpression)) {
          const flowName = blank(flow.name) ? flow.id : `"${flow.name}" (${flow.id})`;
          add('V14', `Flow ${flowName} needs a condition or must be the default flow.`);
        }
      }
    }

    if (rules.nameRequired && blank(node.name)) add('V23', `${subject} needs a name.`);

    for (const flow of inFlows) {
      const other = byId.get(flow.source);
      if (other && !allows(rules.incoming, other.type)) {
        add('V24', `${subject} cannot receive a flow from ${labelOf(other.type)} "${nameOf(other)}".`);
      }
    }
    for (const flow of outFlows) {
      const other = byId.get(flow.target);
      if (other && !allows(rules.outgoing, other.type)) {
        add('V24', `${subject} cannot send a flow to ${labelOf(other.type)} "${nameOf(other)}".`);
      }
    }
  }

  for (const edge of diagram.edges) {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target) continue;
    if (source.id === target.id) report(source.id, 'V19', `Flow ${edge.id} connects this element to itself.`);
    else if ((source.parentId ?? null) !== (target.parentId ?? null)) {
      report(source.id, 'V20', `Flow ${edge.id} crosses a sub-process boundary.`);
    }
  }

  const workflow = config.workflow;
  const countOf = (nodes: BpmnNode[], type: BpmnNodeType) => nodes.filter((n) => n.type === type).length;
  const countMessage = (where: string, type: BpmnNodeType, count: number, limit: ResolvedLimit) =>
    `${where} needs ${describeLimit(limit, count, `${labelOf(type)} element`, `${labelOf(type)} elements`)} (found ${count}).`;

  for (const frame of diagram.nodes) {
    if (frame.type !== 'subProcess') continue;
    const children = levels.get(frame.id) ?? [];
    for (const { type, limit } of workflow.subProcessCount) {
      const count = countOf(children, type);
      if (!breaks(count, limit)) continue;
      if (type === 'startEvent') {
        report(frame.id, 'V9', `An inline sub-process needs exactly one Start Event (found ${count}).`);
      } else if (type === 'endEvent' && count < 1) {
        report(frame.id, 'V10', 'An inline sub-process needs at least one End Event.');
      } else {
        report(frame.id, 'V26', countMessage('This sub-process', type, count, limit));
      }
    }
  }

  for (const { type, limit, scope } of workflow.count) {
    const count = countOf(scope === 'all' ? diagram.nodes : (levels.get('') ?? []), type);
    if (breaks(count, limit)) report(undefined, 'V25', countMessage('The workflow', type, count, limit));
  }
  if (workflow.maxElements !== null && diagram.nodes.length > workflow.maxElements) {
    report(undefined, 'V27', `The workflow can have at most ${workflow.maxElements} elements (found ${diagram.nodes.length}).`);
  }
  if (workflow.nameRequired && blank(diagram.process.name)) {
    report(undefined, 'V31', 'The workflow needs a name.');
  }

  if (workflow.reachableFromStart || workflow.reachesEnd || !workflow.allowLoops) {
    for (const nodes of levels.values()) {
      const ids = new Set(nodes.map((n) => n.id));
      const flows = nodes.flatMap((n) => outgoingOf.get(n.id) ?? []).filter((e) => ids.has(e.target));
      const idsOf = (type: BpmnNodeType) => nodes.filter((n) => n.type === type).map((n) => n.id);
      const fromStart = workflow.reachableFromStart ? reachableFrom(idsOf('startEvent'), flows) : null;
      const toEnd = workflow.reachesEnd ? reachableFrom(idsOf('endEvent'), flows, true) : null;
      const loops = workflow.allowLoops ? null : findLoopMembers([...ids], flows);
      for (const { id } of nodes) {
        if (fromStart && !fromStart.has(id)) report(id, 'V28', 'This element cannot be reached from a Start Event.');
        if (toEnd && !toEnd.has(id)) report(id, 'V29', 'This element has no path to an End Event.');
        if (loops?.has(id)) report(id, 'V30', 'This element is part of a loop, and loops are not allowed.');
      }
    }
  }

  violations.push(...validateUniqueIds(diagram));
  if (options.knownHostRefs) {
    violations.push(...validateHostRefs(diagram, options.knownHostRefs));
  }

  return violations;
}

function validateHostRefs(
  diagram: BpmnDiagram,
  knownHostRefs: Map<string, BpmnNodeType>,
): ValidationViolation[] {
  const violations: ValidationViolation[] = [];
  for (const node of diagram.nodes) {
    if (!node.hostRef) continue;
    const expectedType = knownHostRefs.get(node.hostRef);
    if (expectedType === undefined) {
      violations.push({
        elementId: node.id,
        ruleId: 'V11',
        message: `Host ref "${node.hostRef}" is not in the current palette.`,
      });
    } else if (expectedType !== node.type) {
      violations.push({
        elementId: node.id,
        ruleId: 'V12',
        message: `Host ref "${node.hostRef}" is a ${getNodeDescriptor(expectedType).label} in the palette, but this element is a ${getNodeDescriptor(node.type).label}.`,
      });
    }
  }
  return violations;
}

function validateUniqueIds(diagram: BpmnDiagram): ValidationViolation[] {
  const seen = new Map<string, number>();
  const ids: string[] = [diagram.process.id, ...diagram.nodes.map((n) => n.id), ...diagram.edges.map((e) => e.id)];

  for (const id of ids) {
    seen.set(id, (seen.get(id) ?? 0) + 1);
  }

  const violations: ValidationViolation[] = [];
  for (const [id, count] of seen) {
    if (count > 1) {
      violations.push({
        elementId: id,
        ruleId: 'V5',
        message: `Duplicate ID "${id}" is used ${count} times.`,
      });
    }
  }
  return violations;
}
