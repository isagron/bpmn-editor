import { getNodeDescriptor } from './registry';
import type { BpmnDiagram, BpmnNode, BpmnNodeType } from './types';

export interface ConnectionValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * V9 and V10 come from Story 11 (R11.3), not from the Story 6 table: an inline sub-process
 * needs exactly one start event and at least one end event.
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
  | 'V12';

export interface DiagramValidationOptions {
  /**
   * Host refs the current palette knows, with the node type each one creates. When given,
   * V11 reports an unknown host ref and V12 a node whose type differs from its palette entry.
   */
  knownHostRefs?: Map<string, BpmnNodeType>;
}

export interface ValidationViolation {
  elementId: string;
  ruleId: ValidationRuleId;
  message: string;
}

interface FlowEndpoints {
  source: string;
  target?: string;
}

function countOutgoing(nodeId: string, edges: FlowEndpoints[]): number {
  return edges.filter((e) => e.source === nodeId).length;
}

function countIncoming(nodeId: string, edges: FlowEndpoints[]): number {
  return edges.filter((e) => e.target === nodeId).length;
}

/**
 * Checks whether a new sequence flow from `sourceNode` to `targetNode` is allowed,
 * given the flows that already exist in the diagram.
 *
 * Rules enforced at creation time:
 * - V1: a start event cannot have incoming flows.
 * - V2: a start event can have at most one outgoing flow.
 * - V3: an end event cannot have outgoing flows.
 * - V4: an exclusive Decision can have at most two outgoing flows.
 * - R11.4: a flow cannot cross an inline sub-process boundary, so both ends must share a parent.
 */
export function validateConnection(
  sourceNode: BpmnNode | undefined,
  targetNode: BpmnNode | undefined,
  existingEdges: FlowEndpoints[] = [],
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

  const outgoing = countOutgoing(sourceNode.id, existingEdges);

  if (sourceNode.type === 'startEvent' && outgoing >= 1) {
    return { valid: false, reason: 'A Start Event can have only one outgoing flow.' };
  }

  if (sourceNode.type === 'exclusiveGateway' && outgoing >= 2) {
    return { valid: false, reason: 'A Decision must have exactly two outgoing flows.' };
  }

  return { valid: true };
}

/**
 * Checks a whole diagram and returns every violation. Used by the Validate panel
 * and by export warnings. Rules that are enforced at creation time are re-checked here,
 * because imported files may break them.
 */
export function validateDiagram(
  diagram: BpmnDiagram,
  options: DiagramValidationOptions = {},
): ValidationViolation[] {
  const violations: ValidationViolation[] = [];
  const edges = diagram.edges;

  for (const node of diagram.nodes) {
    const outgoing = countOutgoing(node.id, edges);
    const incoming = countIncoming(node.id, edges);

    if (node.type === 'startEvent') {
      if (incoming > 0) {
        violations.push({
          elementId: node.id,
          ruleId: 'V1',
          message: 'A Start Event cannot have incoming flows.',
        });
      }
      if (outgoing > 1) {
        violations.push({
          elementId: node.id,
          ruleId: 'V2',
          message: `A Start Event can have only one outgoing flow (found ${outgoing}).`,
        });
      }
    }

    if (node.type === 'endEvent' && outgoing > 0) {
      violations.push({
        elementId: node.id,
        ruleId: 'V3',
        message: 'An End Event cannot have outgoing flows.',
      });
    }

    if (node.type === 'exclusiveGateway' && outgoing !== 2) {
      violations.push({
        elementId: node.id,
        ruleId: 'V4',
        message: `A Decision must have exactly two outgoing flows (found ${outgoing}).`,
      });
    }

    if (node.type === 'inclusiveGateway' && outgoing > 0) {
      const defaults = edges.filter((e) => e.source === node.id && e.isDefault).length;
      if (defaults !== 1) {
        violations.push({
          elementId: node.id,
          ruleId: 'V7',
          message: `A Multi Router with outgoing flows must have exactly one default flow (found ${defaults}).`,
        });
      }
    }
  }

  for (const frame of diagram.nodes) {
    if (frame.type !== 'subProcess') continue;
    const children = diagram.nodes.filter((n) => n.parentId === frame.id);

    const starts = children.filter((n) => n.type === 'startEvent').length;
    if (starts !== 1) {
      violations.push({
        elementId: frame.id,
        ruleId: 'V9',
        message: `An inline sub-process needs exactly one Start Event (found ${starts}).`,
      });
    }

    const ends = children.filter((n) => n.type === 'endEvent').length;
    if (ends < 1) {
      violations.push({
        elementId: frame.id,
        ruleId: 'V10',
        message: 'An inline sub-process needs at least one End Event.',
      });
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