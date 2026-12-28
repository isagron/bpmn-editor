import { describe, expect, it, vi } from 'vitest';
import { createCommitRegistry } from '../commitRegistry';

describe('commit registry', () => {
  it('flushes every registered field', () => {
    const registry = createCommitRegistry();
    const a = vi.fn();
    const b = vi.fn();
    registry.register(a);
    registry.register(b);
    registry.flushAll();
    expect(a).toHaveBeenCalledOnce();
    expect(b).toHaveBeenCalledOnce();
  });

  it('stops flushing a field after it unregisters', () => {
    const registry = createCommitRegistry();
    const flush = vi.fn();
    const unregister = registry.register(flush);
    unregister();
    registry.flushAll();
    expect(flush).not.toHaveBeenCalled();
  });

  it('tolerates a flush that unregisters itself', () => {
    const registry = createCommitRegistry();
    const second = vi.fn();
    const unregister = registry.register(() => unregister());
    registry.register(second);
    registry.flushAll();
    expect(second).toHaveBeenCalledOnce();
  });
});
