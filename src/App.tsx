import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  BpmnEditor,
  type BpmnEditorHandle,
  type CanvasMode,
  type ElementExecutionState,
  type WorkflowExecutionState,
} from './editor';

const WORKFLOW_STATES: WorkflowExecutionState[] = ['inProgress', 'paused', 'completed', 'failed', 'terminated'];
const ELEMENT_STATES: ElementExecutionState[] = ['inProgress', 'waiting', 'completed', 'failed'];

const fieldStyle: CSSProperties = { display: 'block', width: '100%', marginTop: 4, boxSizing: 'border-box' };
const buttonStyle: CSSProperties = {
  border: '1px solid #d4d4d8',
  background: '#ffffff',
  borderRadius: 6,
  padding: '6px 10px',
  cursor: 'pointer',
  fontSize: 13,
};
const primaryButtonStyle: CSSProperties = {
  ...buttonStyle,
  background: '#4f46e5',
  borderColor: '#4f46e5',
  color: '#ffffff',
  fontWeight: 600,
};

/** Standalone host harness for editor mode and execution mode. */
export function App() {
  const editorRef = useRef<BpmnEditorHandle>(null);
  const [mode, setMode] = useState<CanvasMode>('editor');
  const [status, setStatus] = useState('Editor mode');
  const [elementId, setElementId] = useState('');
  const [flowId, setFlowId] = useState('');
  const [workflowState, setWorkflowState] = useState<WorkflowExecutionState>('inProgress');
  const [workflowLabel, setWorkflowLabel] = useState('');
  const [elementState, setElementState] = useState<ElementExecutionState>('inProgress');
  const [iteration, setIteration] = useState('1');
  const [retry, setRetry] = useState('0');

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    return editor.subscribe('selection.changed', (event) => {
      if (event.type !== 'selection.changed') return;
      setElementId(event.detail.elementIds[0] ?? '');
      setFlowId(event.detail.connectionIds[0] ?? '');
    });
  }, [mode]);

  const run = (label: string, result: { ok: boolean; error?: { message: string } } | undefined) => {
    if (!result) return;
    setStatus(result.ok ? label : result.error?.message ?? 'Command failed');
  };

  const enterExecution = () => {
    const editor = editorRef.current;
    if (!editor) return null;
    const result = editor.setMode('execution');
    if (result.ok) setMode('execution');
    return result;
  };

  const switchMode = (next: CanvasMode) => {
    const editor = editorRef.current;
    if (!editor) return;
    run(`Switched to ${next} mode`, editor.setMode(next));
    setMode(next);
  };

  const applySampleRun = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const diagram = editor.getDiagram();
    const start = diagram.elements.find((e) => e.type === 'startEvent');
    const task = diagram.elements.find((e) => e.type === 'serviceTask' || e.type === 'userTask' || e.type === 'externalTask');
    const firstFlow = diagram.connections.find((c) => c.source === start?.id);
    const modeResult = enterExecution();
    if (modeResult && !modeResult.ok) {
      run('Sample run', modeResult);
      return;
    }
    editor.setExecutionOverlay({
      workflow: { state: 'paused', label: 'Waiting for user' },
      elements: {
        ...(start ? { [start.id]: { state: 'completed' } } : {}),
        ...(task ? { [task.id]: { state: 'waiting', retry: 1, iteration: 2 } } : {}),
      },
      path: firstFlow ? [firstFlow.id] : [],
    });
    setStatus('Sample execution overlay applied');
  };

  const setWorkflow = () => {
    const modeResult = enterExecution();
    if (modeResult && !modeResult.ok) {
      run('Workflow state', modeResult);
      return;
    }
    run(
      'Workflow state set',
      editorRef.current?.setWorkflowExecution({
        state: workflowState,
        ...(workflowLabel.trim() ? { label: workflowLabel.trim() } : {}),
      }),
    );
  };

  const setElement = () => {
    if (!elementId.trim()) {
      setStatus('Select an element, or type its id, then click Set element.');
      return;
    }
    const modeResult = enterExecution();
    if (modeResult && !modeResult.ok) {
      run('Element overlay', modeResult);
      return;
    }
    run(
      'Element overlay set',
      editorRef.current?.setElementExecution(elementId.trim(), {
        state: elementState,
        iteration: Number(iteration),
        retry: Number(retry),
      }),
    );
  };

  const markPath = () => {
    if (!flowId.trim()) {
      setStatus('Select a flow, or type its id, then click Mark path.');
      return;
    }
    const modeResult = enterExecution();
    if (modeResult && !modeResult.ok) {
      run('Path', modeResult);
      return;
    }
    run('Flow marked on path', editorRef.current?.setConnectionOnPath(flowId.trim(), true));
  };

  return (
    <div style={{ display: 'flex', height: '100%', fontFamily: 'Inter, sans-serif' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <BpmnEditor ref={editorRef} mode={mode} formMode="schema" />
      </div>
      <aside
        style={{
          width: 280,
          borderLeft: '1px solid #e4e4e7',
          padding: 12,
          overflow: 'auto',
          background: '#fafafa',
          fontSize: 13,
        }}
      >
        <h1 style={{ fontSize: 15, margin: '0 0 8px' }}>Host harness</h1>
        <p style={{ margin: '0 0 8px', color: '#52525b' }}>{status}</p>
        <p style={{ margin: '0 0 12px', color: '#3f3f46', lineHeight: 1.4 }}>
          Overlay is stored in both modes and drawn only in Execution. Click Sample run, or fill a
          section and press its Set button. Selecting an element or flow fills its id.
        </p>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <button type="button" style={mode === 'editor' ? primaryButtonStyle : buttonStyle} onClick={() => switchMode('editor')}>
            Editor
          </button>
          <button type="button" style={mode === 'execution' ? primaryButtonStyle : buttonStyle} onClick={() => switchMode('execution')}>
            Execution
          </button>
        </div>
        <button type="button" style={{ ...primaryButtonStyle, marginBottom: 12, width: '100%' }} onClick={applySampleRun}>
          Sample run
        </button>
        <h2 style={{ fontSize: 13, margin: '0 0 8px' }}>Workflow</h2>
        <label style={{ display: 'block', marginBottom: 8 }}>
          Workflow state
          <select
            value={workflowState}
            onChange={(e) => setWorkflowState(e.target.value as WorkflowExecutionState)}
            style={fieldStyle}
          >
            {WORKFLOW_STATES.map((state) => (
              <option key={state} value={state}>{state}</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'block', marginBottom: 8 }}>
          Label
          <input
            value={workflowLabel}
            onChange={(e) => setWorkflowLabel(e.target.value)}
            placeholder="Waiting for user"
            style={fieldStyle}
          />
        </label>
        <button type="button" style={{ ...primaryButtonStyle, width: '100%' }} onClick={setWorkflow}>
          Set workflow
        </button>
        <hr style={{ margin: '12px 0', border: 0, borderTop: '1px solid #e4e4e7' }} />
        <h2 style={{ fontSize: 13, margin: '0 0 8px' }}>Element</h2>
        <label style={{ display: 'block', marginBottom: 8 }}>
          Element id
          <input value={elementId} onChange={(e) => setElementId(e.target.value)} style={fieldStyle} />
        </label>
        <label style={{ display: 'block', marginBottom: 8 }}>
          Element state
          <select
            value={elementState}
            onChange={(e) => setElementState(e.target.value as ElementExecutionState)}
            style={fieldStyle}
          >
            {ELEMENT_STATES.map((state) => (
              <option key={state} value={state}>{state}</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'block', marginBottom: 8 }}>
          Iteration
          <input value={iteration} onChange={(e) => setIteration(e.target.value)} style={fieldStyle} />
        </label>
        <label style={{ display: 'block', marginBottom: 8 }}>
          Retry
          <input value={retry} onChange={(e) => setRetry(e.target.value)} style={fieldStyle} />
        </label>
        <button type="button" style={{ ...primaryButtonStyle, width: '100%' }} onClick={setElement}>
          Set element
        </button>
        <hr style={{ margin: '12px 0', border: 0, borderTop: '1px solid #e4e4e7' }} />
        <h2 style={{ fontSize: 13, margin: '0 0 8px' }}>Path</h2>
        <label style={{ display: 'block', marginBottom: 8 }}>
          Flow id
          <input value={flowId} onChange={(e) => setFlowId(e.target.value)} style={fieldStyle} />
        </label>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" style={{ ...primaryButtonStyle, flex: 1 }} onClick={markPath}>
            Mark path
          </button>
          <button
            type="button"
            style={{ ...buttonStyle, flex: 1 }}
            onClick={() => run('Overlay cleared', editorRef.current?.setExecutionOverlay(null))}
          >
            Clear overlay
          </button>
        </div>
      </aside>
    </div>
  );
}

export default App;
