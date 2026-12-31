import { useContext } from 'react';
import { useNodeId } from '@xyflow/react';
import { ExecutionContext } from '../executionContext';
import { FieldsContext } from '../fieldsContext';

/**
 * Glow around a node that is linked to the selected field. It sits outside the node's own
 * border, so selection and error styles stay visible.
 */
export function NodeLinkGlow() {
  const id = useNodeId();
  const execution = useContext(ExecutionContext).execution;
  const actions = useContext(FieldsContext);
  if (execution || !id || !actions?.glowing?.has(id)) return null;
  return <div aria-hidden className="bpmn-link-glow" />;
}
