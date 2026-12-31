import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FlowLabelEditor } from '../edges/SequenceFlowEdge';

describe('flow labels', () => {
  it('renders the editor with the current label', () => {
    const html = renderToStaticMarkup(<FlowLabelEditor x={10} y={20} value="Yes" onCommit={() => {}} onCancel={() => {}} />);
    expect(html).toContain('value="Yes"');
  });
});
