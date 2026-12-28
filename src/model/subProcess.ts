import { createNode } from './registry';
import type { BpmnNode, Point, Size } from './types';

/** Height of the title bar at the top of a sub-process frame. */
export const SUB_PROCESS_TITLE_HEIGHT = 40;

/** Smallest size a user can resize a frame to. */
export const SUB_PROCESS_MIN_SIZE: Size = { width: 240, height: 160 };

const EVENT_SIZE = 36;
const EDGE_INSET = 48;

/**
 * Creates a new inline sub-process (Story 11) with a start event and an end event inside it
 * (AC11.4). Returns the frame first, then its children. Every position is an absolute
 * diagram coordinate (OQ-8).
 */
export function createSubProcessNodes(position: Point, existingIds: Set<string>, name = ''): BpmnNode[] {
  const frame = createNode('subProcess', position, existingIds, { name });

  const ids = new Set(existingIds);
  ids.add(frame.id);

  // Vertically centre the events in the body, below the title bar.
  const bodyCenterY =
    frame.position.y + SUB_PROCESS_TITLE_HEIGHT + (frame.size.height - SUB_PROCESS_TITLE_HEIGHT) / 2;
  const eventY = bodyCenterY - EVENT_SIZE / 2;

  const start = createNode(
    'startEvent',
    { x: frame.position.x + EDGE_INSET, y: eventY },
    ids,
    { parentId: frame.id },
  );
  ids.add(start.id);

  const end = createNode(
    'endEvent',
    { x: frame.position.x + frame.size.width - EDGE_INSET - EVENT_SIZE, y: eventY },
    ids,
    { parentId: frame.id },
  );

  return [frame, start, end];
}

/** A frame as seen by hit testing: its id and its absolute position and size. */
export interface FrameBox {
  id: string;
  position: Point;
  size: Size;
}

/**
 * Returns the id of the first frame whose box contains `point` (inclusive edges), or undefined.
 * Used to decide whether a dropped element becomes a child of a frame (AC11.1).
 */
export function findContainingFrame(point: Point, frames: FrameBox[], excludeId?: string): string | undefined {
  const frame = frames.find(
    (f) =>
      f.id !== excludeId &&
      point.x >= f.position.x &&
      point.x <= f.position.x + f.size.width &&
      point.y >= f.position.y &&
      point.y <= f.position.y + f.size.height,
  );
  return frame?.id;
}
