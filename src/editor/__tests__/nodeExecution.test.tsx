import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Position, ReactFlowProvider } from '@xyflow/react';
import { ExecutionContext, EMPTY_EXECUTION_VIEW } from '../executionContext';
import { ConnectHandle } from '../nodes/ConnectHandle';
import { NodeExecution } from '../nodes/NodeExecution';
import { WorkflowExecutionBadge } from '../WorkflowExecutionBadge';

describe('execution drawing', () => {
  it('renders no workflow badge until the host sets a state', () => {
    expect(renderToStaticMarkup(<WorkflowExecutionBadge workflow={null} />)).toBe('');
  });

  it('shows the host label on the workflow badge', () => {
    const html = renderToStaticMarkup(
      <WorkflowExecutionBadge workflow={{ state: 'paused', label: 'Waiting for user' }} />,
    );
    expect(html).toContain('Waiting for user');
    expect(html).toContain('role="status"');
  });

  it('hides iteration 1 and retry 0', () => {
    const html = renderToStaticMarkup(
      <ReactFlowProvider>
        <ExecutionContext.Provider
          value={{
            ...EMPTY_EXECUTION_VIEW,
            execution: true,
            overlay: { workflow: null, elements: { n: { iteration: 1, retry: 0 } }, path: [] },
          }}
        >
          <NodeExecution />
        </ExecutionContext.Provider>
      </ReactFlowProvider>,
    );
    expect(html).toBe('');
  });

  it('keeps a source handle in execution mode so sequence flows can attach', () => {
    const html = renderToStaticMarkup(
      <ReactFlowProvider>
        <ExecutionContext.Provider value={{ ...EMPTY_EXECUTION_VIEW, execution: true }}>
          <ConnectHandle id="right" position={Position.Right} />
        </ExecutionContext.Provider>
      </ReactFlowProvider>,
    );
    expect(html).toContain('react-flow__handle');
    expect(html).toContain('source');
    expect(html).not.toContain('bpmn-connect-button');
  });
});
