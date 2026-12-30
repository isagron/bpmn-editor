import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Trash2, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  describeIsoDuration,
  getNodeDescriptor,
  canBeDefaultFlow,
  hasGatewayMode,
  storedGatewayMode,
  type GatewayMode,
  isoToLocalInput,
  isPastDateTime,
  isValidIsoDuration,
  localInputToIsoWithOffset,
  type BpmnNodeType,
  type ProcessMeta,
} from '@/model';
import type { ConnectionPatch, ElementPatch, ProcessPatch } from './commands';
import { TASK_TYPE_OPTIONS } from './elementTypes';
import type { FlowBpmnEdge, FlowBpmnNode } from './types';
import { useCommittedField } from './useCommittedField';

interface PropertiesPanelProps {
  process: ProcessMeta;
  selectedNode: FlowBpmnNode | null;
  selectedEdge: FlowBpmnEdge | null;
  /** Effective mode of the selected gateway, or of the gateway the selected flow leaves. */
  gatewayMode?: GatewayMode | null;
  sourceNodeForEdge: FlowBpmnNode | null;
  existingIds: Set<string>;
  onUpdateProcess: (patch: ProcessPatch) => void;
  onUpdateNode: (nodeId: string, patch: ElementPatch) => void;
  onUpdateEdge: (edgeId: string, patch: ConnectionPatch) => void;
  onDeleteSelected: () => void;
  onClose: () => void;
}

const VALID_ID_REGEX = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

function validateId(value: string, currentId: string, existingIds: Set<string>): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'ID is required.';
  if (!VALID_ID_REGEX.test(trimmed)) {
    return 'Must start with a letter or underscore (XML NCName).';
  }
  if (trimmed !== currentId && existingIds.has(trimmed)) {
    return 'An element with this ID already exists.';
  }
  return null;
}

const ERROR_INPUT_CLASS = 'border-[var(--danger)] focus-visible:ring-[var(--danger)]';

export function PropertiesPanel({
  process,
  selectedNode,
  selectedEdge,
  gatewayMode = null,
  sourceNodeForEdge,
  existingIds,
  onUpdateProcess,
  onUpdateNode,
  onUpdateEdge,
  onDeleteSelected,
  onClose,
}: PropertiesPanelProps) {
  const isOpen = Boolean(selectedNode || selectedEdge);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          initial={{ x: 320, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 320, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="z-20 flex w-80 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--surface)] shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <div>
              <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                {selectedNode
                  ? getNodeDescriptor((selectedNode.type ?? 'serviceTask') as BpmnNodeType).label
                  : 'Sequence Flow'}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                {selectedNode ? selectedNode.id : selectedEdge?.id}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-[var(--text-muted)] hover:text-[var(--danger)]"
                onClick={onDeleteSelected}
                title="Delete element"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-[var(--text-muted)]"
                onClick={onClose}
                title="Close inspector"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            {selectedNode ? (
              <NodePropertiesForm
                key={selectedNode.id}
                node={selectedNode}
                gatewayMode={gatewayMode}
                existingIds={existingIds}
                onUpdate={onUpdateNode}
              />
            ) : selectedEdge ? (
              <EdgePropertiesForm
                key={selectedEdge.id}
                edge={selectedEdge}
                sourceNode={sourceNodeForEdge}
                gatewayMode={gatewayMode}
                existingIds={existingIds}
                onUpdate={onUpdateEdge}
              />
            ) : null}

            {/* Process metadata footer section */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3">
              <div className="mb-2 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Process
              </div>
              <div className="space-y-2">
                <div className="space-y-1">
                  <Label htmlFor="process-id-inline">Process ID</Label>
                  <CommittedInput
                    id="process-id-inline"
                    value={process.id}
                    onCommit={(id) => onUpdateProcess({ id: id.trim() })}
                    errorFor={(draft) => validateId(draft, process.id, existingIds)}
                    blockInvalid
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <Label htmlFor="process-exec-inline">Executable</Label>
                  <Switch
                    id="process-exec-inline"
                    checked={process.isExecutable}
                    onCheckedChange={(checked) => onUpdateProcess({ isExecutable: checked })}
                  />
                </div>
              </div>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

/**
 * A text input that commits after a pause in typing, on blur, or on Enter. `errorFor` describes
 * the draft; with `blockInvalid`, a draft that has an error is never committed.
 */
function CommittedInput({
  id,
  value,
  onCommit,
  errorFor,
  blockInvalid = false,
  hint,
  placeholder,
}: {
  id: string;
  value: string;
  onCommit: (value: string) => void;
  errorFor?: (draft: string) => string | null;
  blockInvalid?: boolean;
  hint?: (draft: string) => ReactNode;
  placeholder?: string;
}) {
  const { draft, setDraft, flush } = useCommittedField(value, onCommit, {
    isValid: blockInvalid && errorFor ? (next) => errorFor(next) === null : undefined,
  });
  const error = errorFor?.(draft) ?? null;

  return (
    <>
      <Input
        id={id}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={flush}
        onKeyDown={(e) => {
          if (e.key === 'Enter') flush();
        }}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        className={error ? ERROR_INPUT_CLASS : ''}
      />
      {error ? <InlineError message={error} /> : hint?.(draft)}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
        {title}
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function InlineError({ message }: { message: string }) {
  return (
    <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--danger)]">
      <AlertCircle className="h-3 w-3 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

function stringProperty(node: FlowBpmnNode, key: string): string {
  const value = node.data.properties?.[key];
  return typeof value === 'string' ? value : '';
}

function NodePropertiesForm({
  node,
  gatewayMode,
  existingIds,
  onUpdate,
}: {
  node: FlowBpmnNode;
  gatewayMode: GatewayMode | null;
  existingIds: Set<string>;
  onUpdate: PropertiesPanelProps['onUpdateNode'];
}) {
  const nodeType = (node.type ?? 'serviceTask') as BpmnNodeType;
  const descriptor = getNodeDescriptor(nodeType);
  const hostRef = node.data.hostRef;
  // The BPMN type of an element created from a host palette entry is fixed (R1.7).
  const canChangeType = descriptor.category === 'tasks' && !hostRef;
  const setProperty = (key: string, value: string) => onUpdate(node.id, { properties: { [key]: value } });

  return (
    <Section title="General">
      <div className="space-y-1.5">
        <Label htmlFor="node-name">Name</Label>
        <CommittedInput
          id="node-name"
          value={node.data.name ?? ''}
          onCommit={(name) => onUpdate(node.id, { name })}
          placeholder="Step name"
        />
      </div>

      {hostRef && (
        <div className="space-y-1">
          <Label>Host ref</Label>
          <p className="font-mono text-[11px] break-all text-[var(--text-secondary)]">{hostRef}</p>
        </div>
      )}

      {hasGatewayMode(nodeType) && (
        <div className="space-y-1.5">
          <Label htmlFor="node-gateway-mode">Mode</Label>
          <select
            id="node-gateway-mode"
            value={storedGatewayMode(node.data.properties) ?? ''}
            onChange={(e) => setProperty('gatewayMode', e.target.value)}
            className="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {!storedGatewayMode(node.data.properties) && (
              <option value="" disabled>
                {gatewayMode ? `Inferred: ${gatewayMode}` : 'Choose a mode'}
              </option>
            )}
            <option value="fork">Fork (splits the flow)</option>
            <option value="join">Join (merges the flow)</option>
          </select>
        </div>
      )}

      {canChangeType && (
        <div className="space-y-1.5">
          <Label htmlFor="node-action-type">BPMN Type</Label>
          <select
            id="node-action-type"
            value={nodeType}
            onChange={(e) => onUpdate(node.id, { type: e.target.value as BpmnNodeType })}
            className="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {TASK_TYPE_OPTIONS.map((option) => (
              <option key={option.type} value={option.type}>
                {option.label} ({option.bpmnTag})
              </option>
            ))}
          </select>
        </div>
      )}

      {nodeType === 'timerEvent' && (
        <div className="space-y-1.5">
          <Label htmlFor="node-duration">Duration (ISO 8601)</Label>
          <CommittedInput
            id="node-duration"
            value={stringProperty(node, 'duration')}
            onCommit={(duration) => setProperty('duration', duration)}
            errorFor={durationError}
            hint={(draft) => {
              const preview = describeIsoDuration(draft.trim());
              return preview && <p className="text-[11px] text-[var(--text-muted)]">Waits {preview}.</p>;
            }}
            placeholder="PT5M"
          />
        </div>
      )}

      {nodeType === 'scheduleEvent' && (
        <ScheduleFields
          dateTime={stringProperty(node, 'dateTime')}
          onChange={(dateTime) => setProperty('dateTime', dateTime)}
        />
      )}

      {nodeType === 'messageEvent' && (
        <div className="space-y-1.5">
          <Label htmlFor="node-message">Message name</Label>
          <CommittedInput
            id="node-message"
            value={stringProperty(node, 'messageName')}
            onCommit={(messageName) => setProperty('messageName', messageName)}
            errorFor={(draft) => (draft.trim().length === 0 ? 'Message name is required.' : null)}
            placeholder="order.received"
          />
        </div>
      )}

      {nodeType === 'callActivity' && (
        <div className="space-y-1.5">
          <Label htmlFor="node-called-element">Called process ID</Label>
          <CommittedInput
            id="node-called-element"
            value={stringProperty(node, 'calledElement')}
            onCommit={(calledElement) => setProperty('calledElement', calledElement)}
            errorFor={calledElementError}
            placeholder="invoicePaymentProcess"
          />
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="node-id">Element ID</Label>
        <CommittedInput
          id="node-id"
          value={node.id}
          onCommit={(id) => onUpdate(node.id, { id: id.trim() })}
          errorFor={(draft) => validateId(draft, node.id, existingIds)}
          blockInvalid
        />
      </div>
    </Section>
  );
}

function durationError(draft: string): string | null {
  const trimmed = draft.trim();
  if (!trimmed) return 'Duration is required.';
  if (!isValidIsoDuration(trimmed)) return 'Use an ISO 8601 duration, for example PT5M.';
  return null;
}

function calledElementError(draft: string): string | null {
  const trimmed = draft.trim();
  if (!trimmed) return 'Called process ID is required.';
  if (!VALID_ID_REGEX.test(trimmed)) return 'Use the process ID: letters, digits, "_", "." or "-".';
  return null;
}

function ScheduleFields({ dateTime, onChange }: { dateTime: string; onChange: (value: string) => void }) {
  const past = isPastDateTime(dateTime);

  return (
    <div className="space-y-1.5">
      <Label htmlFor="node-datetime">Date and time</Label>
      <Input
        id="node-datetime"
        type="datetime-local"
        value={isoToLocalInput(dateTime)}
        onChange={(e) => onChange(localInputToIsoWithOffset(e.target.value) ?? '')}
      />
      {!dateTime && <InlineError message="Pick a date and time." />}
      {past && (
        <p className="mt-1 text-[11px] text-[var(--node-decision)]">
          This date is in the past, so the wait ends at once.
        </p>
      )}
    </div>
  );
}

function EdgePropertiesForm({
  edge,
  sourceNode,
  gatewayMode,
  existingIds,
  onUpdate,
}: {
  edge: FlowBpmnEdge;
  sourceNode: FlowBpmnNode | null;
  gatewayMode: GatewayMode | null;
  existingIds: Set<string>;
  onUpdate: PropertiesPanelProps['onUpdateEdge'];
}) {
  const canBeDefault = canBeDefaultFlow(sourceNode?.type, gatewayMode, edge.data?.isDefault);

  return (
    <>
      <Section title="General">
        <div className="space-y-1.5">
          <Label htmlFor="edge-name">Label</Label>
          <CommittedInput
            id="edge-name"
            value={edge.data?.name ?? ''}
            onCommit={(name) => onUpdate(edge.id, { name })}
            placeholder="e.g. Approved"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="edge-id">Flow ID</Label>
          <CommittedInput
            id="edge-id"
            value={edge.id}
            onCommit={(id) => onUpdate(edge.id, { id: id.trim() })}
            errorFor={(draft) => validateId(draft, edge.id, existingIds)}
            blockInvalid
          />
        </div>
      </Section>

      <Section title="Routing">
        <div className="space-y-1.5">
          <Label htmlFor="edge-condition">Condition Expression</Label>
          <CommittedInput
            id="edge-condition"
            value={edge.data?.conditionExpression ?? ''}
            onCommit={(condition) => onUpdate(edge.id, { conditionExpression: condition || undefined })}
            placeholder="${amount > 1000}"
          />
        </div>

        {canBeDefault && (
          <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/50 px-3 py-2.5">
            <div>
              <Label htmlFor="edge-default" className="text-[var(--text-primary)]">
                Default flow
              </Label>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                Taken when no condition matches
              </p>
            </div>
            <Switch
              id="edge-default"
              checked={Boolean(edge.data?.isDefault)}
              onCheckedChange={(checked) => onUpdate(edge.id, { isDefault: checked })}
            />
          </div>
        )}
      </Section>
    </>
  );
}
