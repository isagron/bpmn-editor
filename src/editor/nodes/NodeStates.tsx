import { useContext } from 'react';
import { useNodeId } from '@xyflow/react';
import { toCssColor } from '@/palette';
import { ElementStatesContext } from '../elementStatesContext';
import { ExecutionContext } from '../executionContext';
import { ActionIcon } from '../icons/ActionIcon';

/**
 * Badges of the host states shown on a node, on its top-left corner. They take no input of
 * their own, so clicks and drags reach the node.
 */
export function NodeStates() {
  const id = useNodeId();
  const execution = useContext(ExecutionContext).execution;
  const view = useContext(ElementStatesContext);
  const states = id ? view?.byNode.get(id) : undefined;
  if (execution) return null;
  if (!view || !states?.length) return null;
  return (
    <div className="absolute -top-1.5 -left-1.5 z-10 flex gap-0.5">
      {states.map((state) => {
        const color = state.color ? toCssColor(state.color) : undefined;
        return (
          <span
            key={state.id}
            style={color ? { color, borderColor: color } : undefined}
            role="img"
            title={state.label}
            aria-label={state.label}
            className="flex h-5 w-5 items-center justify-center rounded-full border border-[var(--text-muted)] bg-[var(--surface)] text-[var(--text-primary)] shadow-sm"
          >
            <ActionIcon icon={state.icon} library={view.library} className="h-3 w-3 shrink-0" />
          </span>
        );
      })}
    </div>
  );
}
