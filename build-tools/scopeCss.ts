import postcss, { type AtRule, type Container, type Rule } from 'postcss';

const ROOT = '.bpmn-editor';

/**
 * Cascade layers are flattened, because unlayered host styles would override every layered
 * rule. Each former layer gets a higher specificity instead, which keeps their order.
 */
const LAYER_RANK: Record<string, number> = { properties: 1, theme: 1, base: 1, components: 2, utilities: 3 };
const UNLAYERED_RANK = 4;

const prefixFor = (rank: number) => ROOT + ':not(#\\#)'.repeat(rank);

function scopeSelector(selector: string, prefix: string): string[] {
  const sel = selector.trim();
  if (sel === ':root' || sel === ':host' || sel === 'html') return [prefix];
  if (sel.startsWith(ROOT) && /^($|[.:[\s])/.test(sel.slice(ROOT.length))) {
    return [prefix + sel.slice(ROOT.length)];
  }
  // Universal rules also apply to the root element itself.
  if (sel === '*') return [prefix, `${prefix} *`];
  if (/^:(:|before|after)/.test(sel)) return [prefix + sel, `${prefix} ${sel}`];
  return [`${prefix} ${sel}`];
}

function scopeRules(container: Container, rank: number) {
  const prefix = prefixFor(rank);
  container.walkRules((rule: Rule) => {
    // Nested rules and keyframe steps are relative to their parent.
    for (let p: Container | undefined = rule.parent as Container; p && p !== container; p = p.parent as Container) {
      if (p.type === 'rule' || (p.type === 'atrule' && /keyframes$/.test((p as AtRule).name))) return;
    }
    rule.selectors = [...new Set(rule.selectors.flatMap((s) => scopeSelector(s, prefix)))];
  });
}

const isLayer = (node: { type: string; name?: string }): node is AtRule =>
  node.type === 'atrule' && node.name === 'layer';

/** Confines the compiled editor stylesheet to elements inside `.bpmn-editor`. */
export function scopeCss(css: string): string {
  const root = postcss.parse(css);
  const ranked: { rank: number; container: Container }[] = [];

  for (const node of [...root.nodes]) {
    if (isLayer(node) && !node.nodes) continue;
    const container = postcss.root({ nodes: [node] });
    let rank = UNLAYERED_RANK;
    container.walkAtRules('layer', (layer) => {
      rank = LAYER_RANK[layer.params.trim()];
      if (!rank) throw new Error(`Unknown cascade layer "${layer.params}"`);
      layer.replaceWith(layer.nodes ?? []);
    });
    scopeRules(container, rank);
    ranked.push({ rank, container });
  }

  const out = postcss.root();
  for (const { container } of ranked.sort((a, b) => a.rank - b.rank)) out.append(container.nodes);
  return out.toString();
}
