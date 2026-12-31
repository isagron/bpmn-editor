import type { BpmnNode, Point } from '../model';

/** Orthogonal waypoints from the source shape to the target shape. */
export function computeDefaultWaypoints(source: BpmnNode, target: BpmnNode): Point[] {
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
