import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReactFlowProvider } from '@xyflow/react';
import type { ValidationViolation } from '@/model';
import { ErrorBadge } from '../nodes/ErrorBadge';

const render = (errors?: ValidationViolation[], variant?: 'badge' | 'inline') =>
  renderToStaticMarkup(
    <ReactFlowProvider>
      <ErrorBadge errors={errors} variant={variant} />
    </ReactFlowProvider>,
  );

describe('ErrorBadge', () => {
  it('renders nothing without errors', () => {
    expect(render()).toBe('');
    expect(render([])).toBe('');
  });

  it.each(['badge', 'inline'] as const)('renders the %s as a closed button for the error list', (variant) => {
    const html = render(
      [
        { elementId: 'a', ruleId: 'host', message: 'Missing owner' },
        { elementId: 'a', ruleId: 'host', message: 'Missing input' },
      ],
      variant,
    );
    expect(html).toContain('<button');
    expect(html).toContain('aria-label="Show 2 issues"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="dialog"');
  });
});
