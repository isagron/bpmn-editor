import { toSvg } from 'html-to-image';
import type { FlowBpmnNode } from './types';
import { absolutePositionOf } from './modelAdapter';
import { getNodeDescriptor, type BpmnNodeType } from '@/model';

/** Space around the diagram in the exported image, in canvas pixels. */
export const SVG_EXPORT_PADDING = 48;

export interface DiagramBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SvgFrame {
  width: number;
  height: number;
  /** CSS transform that places the diagram bounds inside the frame, centered. */
  transform: string;
}

function nodeSize(node: FlowBpmnNode): { width: number; height: number } {
  const fallback =
    node.data.size ?? getNodeDescriptor((node.type ?? 'serviceTask') as BpmnNodeType).defaultSize;
  return {
    width: node.measured?.width ?? node.width ?? fallback.width,
    height: node.measured?.height ?? node.height ?? fallback.height,
  };
}

/** Axis-aligned bounds of every node, using absolute positions so sub-process children count. */
export function boundsOfNodes(nodes: FlowBpmnNode[]): DiagramBounds | null {
  if (nodes.length === 0) return null;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    const position = absolutePositionOf(node, byId);
    const size = nodeSize(node);
    minX = Math.min(minX, position.x);
    minY = Math.min(minY, position.y);
    maxX = Math.max(maxX, position.x + size.width);
    maxY = Math.max(maxY, position.y + size.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Frame that contains the bounds with equal padding on every side, so the diagram is centered. */
export function frameForBounds(bounds: DiagramBounds, padding = SVG_EXPORT_PADDING): SvgFrame {
  const width = Math.max(1, Math.ceil(bounds.width + padding * 2));
  const height = Math.max(1, Math.ceil(bounds.height + padding * 2));
  return {
    width,
    height,
    transform: `translate(${padding - bounds.x}px, ${padding - bounds.y}px) scale(1)`,
  };
}

/** Turns the data URL produced by html-to-image into SVG markup. */
export function svgFromDataUrl(dataUrl: string): string {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) throw new Error('The SVG export did not return a data URL.');
  const header = dataUrl.slice(0, comma);
  const payload = dataUrl.slice(comma + 1);
  return header.includes(';base64') ? atob(payload) : decodeURIComponent(payload);
}

function keepInExport(node: HTMLElement): boolean {
  const classList = node.classList;
  if (!classList) return true;
  return (
    !classList.contains('react-flow__handle') &&
    !classList.contains('react-flow__resize-control') &&
    !classList.contains('react-flow__nodesselection') &&
    !classList.contains('react-flow__node-toolbar') &&
    !classList.contains('bpmn-flow-control') &&
    !classList.contains('bpmn-fields-toggle') &&
    !classList.contains('bpmn-link-glow') &&
    !(node instanceof HTMLInputElement && node.getAttribute('aria-label') === 'Flow label')
  );
}

/**
 * Captures the React Flow viewport as SVG. The viewport transform is replaced so every
 * element is visible and the diagram is centered in the image.
 */
export async function captureDiagramSvg(
  viewport: HTMLElement,
  nodes: FlowBpmnNode[],
  background: string,
  bounds: DiagramBounds | null = boundsOfNodes(nodes),
): Promise<string> {
  if (!bounds || nodes.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="100%" height="100%" fill="${background}"/></svg>`;
  }
  const frame = frameForBounds(bounds);
  const dataUrl = await toSvg(viewport, {
    backgroundColor: background,
    width: frame.width,
    height: frame.height,
    filter: (node) => !(node instanceof HTMLElement) || keepInExport(node),
    style: {
      width: `${frame.width}px`,
      height: `${frame.height}px`,
      transform: frame.transform,
      transformOrigin: 'top left',
    },
  });
  return svgFromDataUrl(dataUrl);
}
