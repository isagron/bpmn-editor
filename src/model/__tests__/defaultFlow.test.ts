import { describe, expect, it } from 'vitest';
import { canBeDefaultFlow } from '../gatewayMode';

describe('canBeDefaultFlow', () => {
  it('allows flows out of exclusive gateways and inclusive forks', () => {
    expect(canBeDefaultFlow('exclusiveGateway', null)).toBe(true);
    expect(canBeDefaultFlow('inclusiveGateway', 'fork')).toBe(true);
    expect(canBeDefaultFlow('inclusiveGateway', null)).toBe(true);
  });

  it('refuses other flows unless they are already the default', () => {
    expect(canBeDefaultFlow('inclusiveGateway', 'join')).toBe(false);
    expect(canBeDefaultFlow('parallelGateway', 'fork')).toBe(false);
    expect(canBeDefaultFlow('userTask', null)).toBe(false);
    expect(canBeDefaultFlow('inclusiveGateway', 'join', true)).toBe(true);
  });
});
