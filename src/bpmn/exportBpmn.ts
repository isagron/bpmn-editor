import type { BpmnDiagram, BpmnNode, Point } from '../model';
import { createExportContext, getConverterByNodeType, type ModdleElement } from './converters';
import { declareEditorNamespace, writeHostRef } from './extensions';
import { bpmnModdle } from './moddle';

function computeDefaultWaypoints(source: BpmnNode, target: BpmnNode): Point[] {
  const sourceCenterX = source.position.x + source.size.width / 2;
  const sourceCenterY = source.position.y + source.size.height / 2;
  const targetCenterX = target.position.x + target.size.width / 2;
  const targetCenterY = target.position.y + target.size.height / 2;

  const dx = targetCenterX - sourceCenterX;
  const dy = targetCenterY - sourceCenterY;

  let start: Point;
  let end: Point;

  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx >= 0) {
      start = { x: source.position.x + source.size.width, y: sourceCenterY };
      end = { x: target.position.x, y: targetCenterY };
    } else {
      start = { x: source.position.x, y: sourceCenterY };
      end = { x: target.position.x + target.size.width, y: targetCenterY };
    }

    if (Math.round(start.y) === Math.round(end.y)) {
      return [
        { x: Math.round(start.x), y: Math.round(start.y) },
        { x: Math.round(end.x), y: Math.round(end.y) },
      ];
    }

    const midX = Math.round((start.x + end.x) / 2);
    return [
      { x: Math.round(start.x), y: Math.round(start.y) },
      { x: midX, y: Math.round(start.y) },
      { x: midX, y: Math.round(end.y) },
      { x: Math.round(end.x), y: Math.round(end.y) },
    ];
  }

  if (dy >= 0) {
    start = { x: sourceCenterX, y: source.position.y + source.size.height };
    end = { x: targetCenterX, y: target.position.y };
  } else {
    start = { x: sourceCenterX, y: source.position.y };
    end = { x: targetCenterX, y: target.position.y + target.size.height };
  }

  if (Math.round(start.x) === Math.round(end.x)) {
    return [
      { x: Math.round(start.x), y: Math.round(start.y) },
      { x: Math.round(end.x), y: Math.round(end.y) },
    ];
  }

  const midY = Math.round((start.y + end.y) / 2);
  return [
    { x: Math.round(start.x), y: Math.round(start.y) },
    { x: Math.round(start.x), y: midY },
    { x: Math.round(end.x), y: midY },
    { x: Math.round(end.x), y: Math.round(end.y) },
  ];
}

/** Key for flow elements that belong to the process itself rather than to a sub-process. */
const PROCESS_CONTAINER = '';

export async function exportBpmnXml(diagram: BpmnDiagram): Promise<string> {
  const planeElements: ModdleElement[] = [];
  const moddleNodeById = new Map<string, ModdleElement>();
  const modelNodeById = new Map<string, BpmnNode>();
  // Flow elements grouped by container: the process, or a sub-process (Story 11).
  const flowElementsByContainer = new Map<string, ModdleElement[]>();
  const ctx = createExportContext(bpmnModdle);
  let usesEditorNamespace = false;

  const pushInto = (container: string, element: ModdleElement) => {
    const list = flowElementsByContainer.get(container) ?? [];
    list.push(element);
    flowElementsByContainer.set(container, list);
  };

  for (const node of diagram.nodes) {
    const converter = getConverterByNodeType(node.type);
    if (!converter) {
      throw new Error(`Unsupported BPMN node type: ${node.type}`);
    }

    const moddleNode = converter.toModdle(bpmnModdle, node, ctx);
    if (node.hostRef) {
      writeHostRef(moddleNode, node.hostRef);
      usesEditorNamespace = true;
    }
    moddleNode.incoming = [];
    moddleNode.outgoing = [];

    pushInto(node.parentId ?? PROCESS_CONTAINER, moddleNode);
    moddleNodeById.set(node.id, moddleNode);
    modelNodeById.set(node.id, node);

    const bounds = bpmnModdle.create('dc:Bounds', {
      x: Math.round(node.position.x),
      y: Math.round(node.position.y),
      width: Math.round(node.size.width),
      height: Math.round(node.size.height),
    });

    // Sub-processes are drawn expanded. Their children use absolute coordinates (OQ-8).
    const shape = bpmnModdle.create('bpmndi:BPMNShape', {
      id: `${node.id}_di`,
      bpmnElement: moddleNode,
      bounds,
      ...(node.type === 'subProcess' ? { isExpanded: true } : {}),
    });

    planeElements.push(shape);
  }

  for (const edge of diagram.edges) {
    const sourceModdle = moddleNodeById.get(edge.source);
    const targetModdle = moddleNodeById.get(edge.target);
    const sourceModel = modelNodeById.get(edge.source);
    const targetModel = modelNodeById.get(edge.target);

    if (!sourceModdle || !targetModdle || !sourceModel || !targetModel) {
      continue;
    }

    const flowAttrs: Record<string, unknown> = {
      id: edge.id,
      name: edge.name || undefined,
      sourceRef: sourceModdle,
      targetRef: targetModdle,
    };

    if (edge.conditionExpression && edge.conditionExpression.length > 0) {
      flowAttrs.conditionExpression = bpmnModdle.create('bpmn:FormalExpression', {
        body: edge.conditionExpression,
      });
    }

    const sequenceFlow = bpmnModdle.create('bpmn:SequenceFlow', flowAttrs);

    sourceModdle.outgoing.push(sequenceFlow);
    targetModdle.incoming.push(sequenceFlow);

    if (edge.isDefault) {
      sourceModdle.default = sequenceFlow;
    }

    // A flow lives in the container of its endpoints. The editor keeps both ends in one container (R11.4).
    pushInto(sourceModel.parentId ?? PROCESS_CONTAINER, sequenceFlow);

    const waypoints =
      edge.waypoints && edge.waypoints.length >= 2
        ? edge.waypoints
        : computeDefaultWaypoints(sourceModel, targetModel);

    const diEdge = bpmnModdle.create('bpmndi:BPMNEdge', {
      id: `${edge.id}_di`,
      bpmnElement: sequenceFlow,
      waypoint: waypoints.map((wp) =>
        bpmnModdle.create('dc:Point', {
          x: Math.round(wp.x),
          y: Math.round(wp.y),
        }),
      ),
    });

    planeElements.push(diEdge);
  }

  // Nest each container's elements inside its sub-process element.
  for (const [container, elements] of flowElementsByContainer) {
    if (container === PROCESS_CONTAINER) continue;
    const subProcess = moddleNodeById.get(container);
    if (subProcess) {
      subProcess.flowElements = elements;
    }
  }

  const process = bpmnModdle.create('bpmn:Process', {
    id: diagram.process.id || 'Process_1',
    name: diagram.process.name || undefined,
    isExecutable: diagram.process.isExecutable,
    flowElements: flowElementsByContainer.get(PROCESS_CONTAINER) ?? [],
  });

  const plane = bpmnModdle.create('bpmndi:BPMNPlane', {
    id: `BPMNPlane_${process.id}`,
    bpmnElement: process,
    planeElement: planeElements,
  });

  const bpmnDiagram = bpmnModdle.create('bpmndi:BPMNDiagram', {
    id: `BPMNDiagram_${process.id}`,
    plane,
  });

  const definitions = bpmnModdle.create('bpmn:Definitions', {
    id: `Definitions_${process.id}`,
    targetNamespace: diagram.process.targetNamespace ?? 'http://bpmn.io/schema/bpmn',
    exporter: 'bpmn-editor',
    exporterVersion: '0.1.0',
    // Messages are root elements, so they go before the process (R9.1, AC9.1).
    rootElements: [...ctx.messages(), process],
    diagrams: [bpmnDiagram],
  });
  if (usesEditorNamespace) {
    declareEditorNamespace(definitions);
  }

  const { xml } = await bpmnModdle.toXML(definitions, { format: true });
  return xml;
}
