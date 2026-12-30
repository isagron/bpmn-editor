import type { BpmnNodeProperties } from './types';

/** A fork splits the flow and a join merges it. Stored as the `gatewayMode` property. */
export type GatewayMode = 'fork' | 'join';

export function isGatewayMode(value: unknown): value is GatewayMode {
  return value === 'fork' || value === 'join';
}

/** Only inclusive and parallel gateways have a mode. */
export function hasGatewayMode(type: string | null | undefined): boolean {
  return type === 'inclusiveGateway' || type === 'parallelGateway';
}

export function storedGatewayMode(properties: BpmnNodeProperties | undefined): GatewayMode | null {
  const mode = properties?.gatewayMode;
  return isGatewayMode(mode) ? mode : null;
}

/** Infers the mode of a gateway that stores none. Null when the flows do not tell. */
export function inferGatewayMode(incoming: number, outgoing: number): GatewayMode | null {
  if (outgoing > 1 && incoming <= 1) return 'fork';
  if (incoming > 1 && outgoing <= 1) return 'join';
  if (incoming > 1 && outgoing > 1) return incoming > outgoing ? 'join' : 'fork';
  return null;
}

export function resolveGatewayMode(
  properties: BpmnNodeProperties | undefined,
  incoming: number,
  outgoing: number,
): GatewayMode | null {
  return storedGatewayMode(properties) ?? inferGatewayMode(incoming, outgoing);
}

/** Counts the incoming and outgoing flows of every element. */
export function countFlows(edges: readonly { source: string; target: string }[]) {
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, number>();
  for (const edge of edges) {
    outgoing.set(edge.source, (outgoing.get(edge.source) ?? 0) + 1);
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
  }
  return {
    incoming: (id: string) => incoming.get(id) ?? 0,
    outgoing: (id: string) => outgoing.get(id) ?? 0,
  };
}

/**
 * Whether a flow leaving a node of `sourceType` can be its default flow. A flow that is already
 * the default stays editable, so the user can clear it.
 */
export function canBeDefaultFlow(
  sourceType: string | null | undefined,
  mode: GatewayMode | null,
  isDefault = false,
): boolean {
  if (isDefault || sourceType === 'exclusiveGateway') return true;
  return sourceType === 'inclusiveGateway' && mode !== 'join';
}
