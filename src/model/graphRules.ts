interface Flow {
  source: string;
  target: string;
}

function adjacency(flows: readonly Flow[], reverse: boolean): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const flow of flows) {
    const [from, to] = reverse ? [flow.target, flow.source] : [flow.source, flow.target];
    const list = map.get(from);
    if (list) list.push(to);
    else map.set(from, [to]);
  }
  return map;
}

/** Ids reachable from `origins` along the flows, or against them when `reverse` is set. */
export function reachableFrom(origins: readonly string[], flows: readonly Flow[], reverse = false): Set<string> {
  const next = adjacency(flows, reverse);
  const seen = new Set(origins);
  const stack = [...origins];
  while (stack.length > 0) {
    for (const id of next.get(stack.pop()!) ?? []) {
      if (!seen.has(id)) {
        seen.add(id);
        stack.push(id);
      }
    }
  }
  return seen;
}

/** Ids that lie on a loop: members of a strongly connected component, or self-connected. */
export function findLoopMembers(ids: readonly string[], flows: readonly Flow[]): Set<string> {
  const next = adjacency(flows, false);
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const members = new Set<string>();
  let counter = 0;

  // Iterative Tarjan, so long chains cannot overflow the call stack.
  for (const root of ids) {
    if (index.has(root)) continue;
    const work: { id: string; i: number }[] = [];
    const visit = (id: string) => {
      index.set(id, counter);
      low.set(id, counter);
      counter += 1;
      stack.push(id);
      onStack.add(id);
      work.push({ id, i: 0 });
    };
    visit(root);
    while (work.length > 0) {
      const frame = work[work.length - 1];
      const targets = next.get(frame.id) ?? [];
      if (frame.i < targets.length) {
        const to = targets[frame.i++];
        if (to === frame.id) members.add(to);
        if (!index.has(to)) visit(to);
        else if (onStack.has(to)) low.set(frame.id, Math.min(low.get(frame.id)!, index.get(to)!));
        continue;
      }
      work.pop();
      const parent = work[work.length - 1];
      if (parent) low.set(parent.id, Math.min(low.get(parent.id)!, low.get(frame.id)!));
      if (low.get(frame.id) === index.get(frame.id)) {
        const component: string[] = [];
        let id: string;
        do {
          id = stack.pop()!;
          onStack.delete(id);
          component.push(id);
        } while (id !== frame.id);
        if (component.length > 1) for (const member of component) members.add(member);
      }
    }
  }
  return members;
}
