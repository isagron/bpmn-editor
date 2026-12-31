import { getNodeDescriptor, type BpmnDiagram, type BpmnEdge, type BpmnNode, type Point } from '../model';
import { getConverterForModdleElement, type ModdleElement } from './converters';
import { findEditorPrefixes, readHostRef, resolveExtensionNamespace, type ExtensionNamespace } from './extensions';
import { layoutImportedDiagram } from './importLayout';
import { bpmnModdle } from './moddle';

interface FlowEntry {
  element: ModdleElement;
  /** ID of the sub-process that contains the element, or undefined for the process. */
  parentId?: string;
}

/** Depth-first walk: each element is listed before the elements inside it. */
function collectFlowElements(elements: ModdleElement[], parentId: string | undefined): FlowEntry[] {
  const entries: FlowEntry[] = [];
  for (const element of elements) {
    entries.push({ element, parentId });
    if (element.$type === 'bpmn:SubProcess') {
      entries.push(...collectFlowElements(element.flowElements ?? [], element.id));
    }
  }
  return entries;
}

export async function importBpmnXml(xml: string, extensionNamespace?: ExtensionNamespace): Promise<BpmnDiagram> {
  const namespace = resolveExtensionNamespace(extensionNamespace);
  const { rootElement: definitions } = await bpmnModdle.fromXML(xml);

  const rootElements: ModdleElement[] = definitions.rootElements ?? [];
  const process = rootElements.find((el) => el.$type === 'bpmn:Process');

  if (!process) {
    throw new Error('No bpmn:Process element found in BPMN XML.');
  }

  // Index BPMNDI shapes and edges by bpmnElement id
  const shapeByElementId = new Map<string, ModdleElement>();
  const edgeByElementId = new Map<string, ModdleElement>();

  const diagrams: ModdleElement[] = definitions.diagrams ?? [];
  const planeElements: ModdleElement[] = diagrams[0]?.plane?.planeElement ?? [];

  for (const diElement of planeElements) {
    const refId: string | undefined = diElement.bpmnElement?.id;
    if (!refId) continue;

    if (diElement.$type === 'bpmndi:BPMNShape') {
      shapeByElementId.set(refId, diElement);
    } else if (diElement.$type === 'bpmndi:BPMNEdge') {
      edgeByElementId.set(refId, diElement);
    }
  }

  // Flatten the process and every sub-process into one list, remembering each element's container.
  const entries = collectFlowElements(process.flowElements ?? [], undefined);
  const editorPrefixes = findEditorPrefixes(definitions, namespace.uri);
  const nodes: BpmnNode[] = [];
  const defaultFlowIds = new Set<string>();

  let fallbackIndex = 0;

  for (const { element, parentId } of entries) {
    if (element.$type === 'bpmn:SequenceFlow') continue;

    const converter = getConverterForModdleElement(element, editorPrefixes);
    if (!converter) continue;

    if (element.default?.id) {
      defaultFlowIds.add(element.default.id);
    }

    const descriptor = getNodeDescriptor(converter.nodeType);
    const shape = shapeByElementId.get(element.id);
    const bounds = shape?.bounds;

    const position: Point = bounds
      ? { x: Math.round(Number(bounds.x)), y: Math.round(Number(bounds.y)) }
      : { x: 100 + fallbackIndex * 160, y: 200 };

    const size = bounds
      ? {
          width: Math.round(Number(bounds.width)),
          height: Math.round(Number(bounds.height)),
        }
      : { ...descriptor.defaultSize };

    fallbackIndex += 1;

    const node: BpmnNode = {
      id: element.id,
      type: converter.nodeType,
      name: element.name ?? '',
      position,
      size,
      properties: converter.fromModdle(element),
    };
    if (parentId) {
      node.parentId = parentId;
    }
    const hostRef = readHostRef(element, editorPrefixes);
    if (hostRef) {
      node.hostRef = hostRef;
    }
    nodes.push(node);
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges: BpmnEdge[] = [];

  for (const { element } of entries) {
    if (element.$type !== 'bpmn:SequenceFlow') continue;

    const sourceId: string | undefined = element.sourceRef?.id;
    const targetId: string | undefined = element.targetRef?.id;
    if (!sourceId || !targetId || !nodeIds.has(sourceId) || !nodeIds.has(targetId)) {
      continue;
    }

    const diEdge = edgeByElementId.get(element.id);
    const waypoints: Point[] | undefined =
      Array.isArray(diEdge?.waypoint) && diEdge.waypoint.length >= 2
        ? diEdge.waypoint.map((wp: ModdleElement) => ({
            x: Math.round(Number(wp.x)),
            y: Math.round(Number(wp.y)),
          }))
        : undefined;

    const conditionBody: string | undefined =
      typeof element.conditionExpression?.body === 'string' &&
      element.conditionExpression.body.length > 0
        ? element.conditionExpression.body
        : undefined;

    const edge: BpmnEdge = {
      id: element.id,
      source: sourceId,
      target: targetId,
      name: element.name ?? '',
    };

    if (conditionBody !== undefined) {
      edge.conditionExpression = conditionBody;
    }

    if (defaultFlowIds.has(element.id)) {
      edge.isDefault = true;
    }

    if (waypoints) {
      edge.waypoints = waypoints;
    }

    edges.push(edge);
  }

  return layoutImportedDiagram({
    process: {
      id: process.id ?? 'Process_1',
      name: process.name ?? '',
      isExecutable: process.isExecutable ?? true,
      targetNamespace: definitions.targetNamespace ?? 'http://bpmn.io/schema/bpmn',
    },
    nodes,
    edges,
  });
}
