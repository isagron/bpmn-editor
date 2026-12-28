import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  MarkerType,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type EdgeChange,
  type IsValidConnection,
  type NodeChange,
  type OnConnectEnd,
} from '@xyflow/react';
import { exportBpmnXml, getConverterByNodeType, importBpmnXml } from '@/bpmn';
import {
  ACTIONS_FOLDER_ID,
  addElementToFolder,
  addRevision2Elements,
  collectPaletteIds,
  createDefaultPalette,
  PALETTE_REVISION,
  createUniquePaletteId,
  buildPaletteDocument,
  findPaletteFolder,
  loadCustomIconLibrary,
  mergeMissingIcons,
  saveCustomIconLibrary,
  splitEmbeddedIcons,
  type CustomIcon,
  type CustomIconLibrary,
  type PaletteFolder,
  flattenPaletteElements,
  LEGACY_ACTIONS_STORAGE_KEY,
  migrateLegacyActions,
  parseLegacyActions,
  parsePaletteJson,
  removePaletteNode,
  resolvePaletteTree,
  validatePaletteConfig,
  type PaletteConfig,
  type PaletteValidationError,
  type PaletteValidationResult,
  type ResolvedPaletteElement,
} from '@/palette';
import {
  createEmptyDiagram,
  createNode,
  createSubProcessNodes,
  findContainingFrame,
  generateElementId,
  validateConnection,
  validateDiagram,
  type BpmnDiagram,
  type BpmnNode,
  type BpmnNodeType,
} from '@/model';
import {
  appendToLog,
  createEvent,
  createEventBus,
  createTransactionId,
  diffSnapshots,
  loadEventLogSettings,
  sameSelection,
  saveEventLogSettings,
  selectionOf,
  shouldPrintToConsole,
  toConnectionSnapshot,
  toDiagramReplacedDetail,
  toElementSnapshot,
  toStructuralSnapshot,
  type CanvasEvent,
  type CanvasEventCause,
  type CanvasEventHandler,
  type CanvasEventType,
  type ConnectionSnapshot,
  type DiagramReplacedDetail,
  type ElementSnapshot,
  type EventBus,
  type EventLogSettings,
  type SelectionIds,
} from '@/events';
import { AddElementModal, type AddElementPayload } from './AddElementModal';
import { AddCategoryModal, type AddCategoryPayload } from './AddCategoryModal';
import { CanvasControls } from './CanvasControls';
import {
  applySelection,
  carrySelection,
  selectIds,
  updateConnection,
  updateElement,
  updateProcess,
  type CommandOutcome,
  type CommandResult,
  type ConnectionPatch,
  type ElementPatch,
  type ProcessPatch,
} from './commands';
import { CommandPalette } from './CommandPalette';
import { CommitRegistryContext, createCommitRegistry } from './commitRegistry';
import { EventLogPanel } from './EventLogPanel';
import {
  cloneHostEntry,
  hostRedoStates,
  hostUndoStates,
  type HistoryStep,
  type HostEntryRecord,
} from './historyModel';
import {
  absolutePositionOf,
  applyHostRefAccents,
  diagramToFlow,
  flowToDiagram,
  sortParentsFirst,
  toFlowNode,
} from './modelAdapter';
import { edgeTypes, nodeTypes } from './nodes';
import { nodeAccentColor } from './nodes/nodeAccent';
import { Palette } from './Palette';
import { PropertiesPanel } from './PropertiesPanel';
import { Toast, type ToastState } from './Toast';
import { Toolbar } from './Toolbar';
import { ValidationPanel } from './ValidationPanel';
import type { BpmnNodeData, EditorSnapshot, FlowBpmnEdge, FlowBpmnNode } from './types';
import { useHistory } from './useHistory';

/** A host change recorded in the editor's undo timeline. */
export type HostHistoryEntry = HostEntryRecord;

export type PaletteLoadResult = { ok: true } | { ok: false; errors: PaletteValidationError[] };

export interface BpmnEditorHandle {
  subscribe(type: CanvasEventType | '*', handler: CanvasEventHandler): () => void;

  getElement(id: string): ElementSnapshot | null;
  getConnection(id: string): ConnectionSnapshot | null;
  getDiagram(): DiagramReplacedDetail;
  getSelection(): SelectionIds;

  updateElement(id: string, patch: ElementPatch): CommandResult;
  updateConnection(id: string, patch: ConnectionPatch): CommandResult;
  updateProcess(patch: ProcessPatch): CommandResult;
  select(ids: Partial<SelectionIds>): CommandResult;

  recordChange(entry: HostHistoryEntry): CommandResult;
  transaction(fn: () => void): void;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;

  /**
   * Replaces the palette with a palette document: an object, or a JSON string. An invalid
   * document keeps the current palette and returns the errors.
   */
  loadPalette(document: unknown): PaletteLoadResult;
}

/** The palette the user is editing when no `paletteConfig` prop is given. */
const PALETTE_STORAGE_KEY = 'bpmn-editor-palette';
/** Which built-in palette revision the saved palette was upgraded to (see `src/palette/revision.ts`). */
const PALETTE_REVISION_STORAGE_KEY = 'bpmn-editor-palette-revision';

/**
 * Brings a saved palette up to the current built-in revision, once. Only the elements that the
 * revision added are merged in, and the upgraded palette is saved straight away.
 */
function upgradeStoredPalette(saved: PaletteConfig): PaletteConfig {
  const revision = Number(localStorage.getItem(PALETTE_REVISION_STORAGE_KEY) ?? '1');
  if (revision >= PALETTE_REVISION) return saved;

  const upgraded = addRevision2Elements(saved, createDefaultPalette());
  localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(upgraded));
  localStorage.setItem(PALETTE_REVISION_STORAGE_KEY, String(PALETTE_REVISION));
  return upgraded;
}

/**
 * Starts from the saved palette. If there is none yet, starts from the built-in palette
 * and moves any legacy action templates into its Actions folder.
 */
function loadStoredPalette(): PaletteConfig {
  try {
    const raw = localStorage.getItem(PALETTE_STORAGE_KEY);
    if (raw) {
      const result = parsePaletteJson(raw);
      if (result.ok) return upgradeStoredPalette(result.config);
    }
    const legacyRaw = localStorage.getItem(LEGACY_ACTIONS_STORAGE_KEY);
    if (legacyRaw) {
      const actions = parseLegacyActions(JSON.parse(legacyRaw));
      return migrateLegacyActions(createDefaultPalette(), actions);
    }
  } catch {
    // ignore storage and parse errors; fall back to the built-in palette
  }
  return createDefaultPalette();
}

/** Targets where the browser's own text editing (and text undo) must keep the keys. */
function isTextEntryTarget(target: Node): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function downloadFile(filename: string, contents: string, mimeType: string) {
  const blob = new Blob([contents], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function createShowcaseDiagram(): BpmnDiagram {
  return {
    process: {
      id: 'orderApprovalWorkflow',
      name: 'Order Approval Workflow',
      isExecutable: true,
      targetNamespace: 'http://bpmn.io/schema/bpmn',
    },
    nodes: [
      {
        id: 'StartEvent_1',
        type: 'startEvent',
        name: 'Order Received',
        position: { x: 40, y: 180 },
        size: { width: 36, height: 36 },
        properties: {},
      },
      {
        id: 'ServiceTask_1',
        type: 'serviceTask',
        name: 'Validate Order',
        position: { x: 240, y: 164 },
        size: { width: 240, height: 68 },
        properties: {},
      },
      {
        id: 'ExclusiveGateway_1',
        type: 'exclusiveGateway',
        name: 'Amount Check',
        position: { x: 560, y: 168 },
        size: { width: 152, height: 58 },
        properties: {},
      },
      {
        id: 'ServiceTask_2',
        type: 'serviceTask',
        name: 'Notify Finance',
        position: { x: 820, y: 60 },
        size: { width: 240, height: 68 },
        properties: {},
      },
      {
        id: 'ServiceTask_3',
        type: 'serviceTask',
        name: 'Auto Approve',
        position: { x: 820, y: 260 },
        size: { width: 240, height: 68 },
        properties: {},
      },
      {
        id: 'EndEvent_1',
        type: 'endEvent',
        name: 'Completed',
        position: { x: 1160, y: 180 },
        size: { width: 36, height: 36 },
        properties: {},
      },
    ],
    edges: [
      {
        id: 'Flow_1',
        source: 'StartEvent_1',
        target: 'ServiceTask_1',
        name: '',
      },
      {
        id: 'Flow_2',
        source: 'ServiceTask_1',
        target: 'ExclusiveGateway_1',
        name: '',
      },
      {
        id: 'Flow_3',
        source: 'ExclusiveGateway_1',
        target: 'ServiceTask_2',
        name: 'Amount > 1000',
        conditionExpression: '${amount > 1000}',
      },
      {
        id: 'Flow_4',
        source: 'ExclusiveGateway_1',
        target: 'ServiceTask_3',
        name: 'Standard',
        isDefault: true,
      },
      {
        id: 'Flow_5',
        source: 'ServiceTask_2',
        target: 'EndEvent_1',
        name: '',
      },
      {
        id: 'Flow_6',
        source: 'ServiceTask_3',
        target: 'EndEvent_1',
        name: '',
      },
    ],
  };
}

function createInitialSnapshot(): EditorSnapshot {
  const diagram = createShowcaseDiagram();
  const { nodes, edges } = diagramToFlow(diagram);
  return {
    process: diagram.process,
    nodes,
    edges,
  };
}

const bpmnTypeOf = (nodeType: BpmnNodeType): string =>
  getConverterByNodeType(nodeType)?.bpmnType ?? `bpmn:${nodeType}`;

function snapshotOf(state: EditorSnapshot) {
  return toStructuralSnapshot(state.nodes, state.edges, state.process, bpmnTypeOf);
}

const NO_SELECTION: SelectionIds = { elementIds: [], connectionIds: [] };

interface CommitOptions {
  cause?: CanvasEventCause;
  hostEntries?: HostEntryRecord[];
  /** The state the change started from, when the present was already changed in place. */
  baseline?: EditorSnapshot;
  /** Keep the state but create no undo step and publish nothing when nothing in the catalog changed. */
  skipIfUnchanged?: boolean;
}

/** The last action that changed the diagram. Selection and history events reuse its cause. */
interface ActionContext {
  cause: CanvasEventCause;
  transactionId: string;
  consumed: boolean;
}

/** A host `transaction` in progress: everything inside becomes one undo step. */
interface OpenTransaction {
  id: string;
  baseline: EditorSnapshot;
  pushed: boolean;
}

const BpmnEditorInner = forwardRef<BpmnEditorHandle, BpmnEditorProps>(
  function BpmnEditorInner(
    { paletteConfig: paletteProp, formMode = 'schema', keyboardShortcuts = true },
    ref,
  ) {
  const rootRef = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, fitView, zoomIn, zoomOut } = useReactFlow<
    FlowBpmnNode,
    FlowBpmnEdge
  >();
  const history = useHistory<EditorSnapshot>(createInitialSnapshot);
  const {
    getPresent,
    canUndoNow,
    canRedoNow,
    push: pushHistory,
    amend: amendHistory,
    replace: replaceHistory,
    undo: undoHistory,
    redo: redoHistory,
    reset: resetHistory,
  } = history;
  const { process, nodes, edges } = history.present;

  const [snapToGrid, setSnapToGrid] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  /** Folder that the Add element dialog writes to. `null` means the dialog is closed. */
  const [addTargetFolderId, setAddTargetFolderId] = useState<string | null>(null);
  /** True after palette edits that have not been exported yet. */
  const [paletteDirty, setPaletteDirty] = useState(false);
  const [palette, setPalette] = useState<PaletteConfig>(() => paletteProp ?? loadStoredPalette());
  /** Shared custom icon library (R3.5c). Kept in browser storage, not in the palette document. */
  const [customIcons, setCustomIcons] = useState<CustomIconLibrary>(loadCustomIconLibrary);
  const [addCategoryOpen, setAddCategoryOpen] = useState(false);
  const [paletteErrors, setPaletteErrors] = useState<PaletteValidationError[]>([]);
  const paletteFileInput = useRef<HTMLInputElement>(null);
  const paletteTree = useMemo(() => resolvePaletteTree(palette), [palette]);
  const paletteElements = useMemo(() => flattenPaletteElements(paletteTree), [paletteTree]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [validationOpen, setValidationOpen] = useState(false);
  const [eventLogOpen, setEventLogOpen] = useState(false);
  const [eventLog, setEventLog] = useState<CanvasEvent[]>([]);
  const [eventLogSettings, setEventLogSettings] = useState<EventLogSettings>(loadEventLogSettings);
  // Reason from the most recent rejected connection hover, shown if the drop is refused.
  const rejectionReason = useRef<string | null>(null);
  const busRef = useRef<EventBus | null>(null);
  if (busRef.current === null) busRef.current = createEventBus();
  const bus = busRef.current;
  const commitRegistryRef = useRef(createCommitRegistry());
  const commitRegistry = commitRegistryRef.current;
  const pendingEventsRef = useRef<CanvasEvent[]>([]);
  const [eventFlushTick, setEventFlushTick] = useState(0);
  const eventLogSettingsRef = useRef(eventLogSettings);
  eventLogSettingsRef.current = eventLogSettings;
  /** Diagram state captured when a drag starts, so the commit diffs and undoes against it. */
  const dragBaselineRef = useRef<EditorSnapshot | null>(null);
  /** State before a delete that React Flow reports in two calls (edges, then nodes). */
  const pendingRemovalRef = useRef<EditorSnapshot | null>(null);
  const actionContextRef = useRef<ActionContext | null>(null);
  const transactionRef = useRef<OpenTransaction | null>(null);

  const colorByHostRef = useMemo(() => {
    const map = new Map<string, string>();
    for (const element of paletteElements) {
      if (element.hostRef) map.set(element.hostRef, element.color);
    }
    return map;
  }, [paletteElements]);

  const knownHostRefs = useMemo(() => {
    const map = new Map<string, BpmnNodeType>();
    for (const element of paletteElements) {
      if (element.hostRef) map.set(element.hostRef, element.nodeType);
    }
    return map;
  }, [paletteElements]);

  const enqueueEvents = useCallback((events: CanvasEvent[]) => {
    if (events.length === 0) return;
    pendingEventsRef.current.push(...events);
    setEventFlushTick((tick) => tick + 1);
  }, []);

  const startAction = useCallback((cause: CanvasEventCause, transactionId = createTransactionId()) => {
    actionContextRef.current = { cause, transactionId, consumed: false };
    return transactionId;
  }, []);

  /** Cause and transaction for an event that follows the last action, or a fresh user edit. */
  const currentActionContext = useCallback((): { cause: CanvasEventCause; transactionId: string } => {
    const context = actionContextRef.current;
    if (context && !context.consumed) return context;
    return { cause: 'edit', transactionId: createTransactionId() };
  }, []);

  /**
   * Applies one change to the diagram: one undo step and the catalog events for the difference.
   * Inside a host transaction the change joins the open undo step and publishes at the end.
   */
  const commit = useCallback(
    (next: EditorSnapshot, options: CommitOptions = {}) => {
      const hostEntries = options.hostEntries ?? [];
      const transaction = transactionRef.current;
      if (transaction) {
        if (transaction.pushed) {
          amendHistory(next, hostEntries);
        } else {
          pushHistory(next, { hostEntries });
          transaction.pushed = true;
        }
        return;
      }

      const cause = options.cause ?? 'edit';
      const before = options.baseline ?? getPresent();
      const transactionId = createTransactionId();
      const events = diffSnapshots(snapshotOf(before), snapshotOf(next), cause, transactionId);
      if (options.skipIfUnchanged && events.length === 0 && hostEntries.length === 0) {
        replaceHistory(next);
        return;
      }
      pushHistory(next, { hostEntries, baseline: options.baseline });
      startAction(cause, transactionId);
      enqueueEvents(events);
    },
    [getPresent, pushHistory, amendHistory, replaceHistory, startAction, enqueueEvents],
  );

  /** Stages a delete so the edge and node removals React Flow reports separately become one step. */
  const stageRemoval = useCallback(
    (next: EditorSnapshot) => {
      if (pendingRemovalRef.current === null) {
        pendingRemovalRef.current = getPresent();
        queueMicrotask(() => {
          const baseline = pendingRemovalRef.current;
          pendingRemovalRef.current = null;
          if (baseline) commit(getPresent(), { baseline });
        });
      }
      replaceHistory(next);
    },
    [getPresent, replaceHistory, commit],
  );

  /**
   * Moves the diagram to a history step. Selection is never an undo step (R4.4), so the current
   * selection is kept, following any id the step changes.
   */
  const applyHistoryStep = useCallback(
    (step: HistoryStep<EditorSnapshot>, selection: SelectionIds, cause: 'undo' | 'redo') => {
      const transactionId = startAction(cause);
      const diagramEvents = diffSnapshots(snapshotOf(step.before), snapshotOf(step.after), cause, transactionId);
      replaceHistory(applySelection(step.after, carrySelection(selection, diagramEvents)));
      if (step.hostEntries.length === 0) {
        enqueueEvents(diagramEvents);
      } else if (cause === 'undo') {
        // The host restores its data before it sees the diagram events.
        const entries = hostUndoStates(step.hostEntries);
        enqueueEvents([createEvent('history.undo', { entries }, cause, transactionId), ...diagramEvents]);
      } else {
        // Elements exist again before the host sets their data.
        const entries = hostRedoStates(step.hostEntries);
        enqueueEvents([...diagramEvents, createEvent('history.redo', { entries }, cause, transactionId)]);
      }
    },
    [startAction, replaceHistory, enqueueEvents],
  );

  const performUndo = useCallback(() => {
    commitRegistry.flushAll();
    if (transactionRef.current) return;
    const selection = selectionOf(getPresent().nodes, getPresent().edges);
    const step = undoHistory();
    if (step) applyHistoryStep(step, selection, 'undo');
  }, [commitRegistry, getPresent, undoHistory, applyHistoryStep]);

  const performRedo = useCallback(() => {
    commitRegistry.flushAll();
    if (transactionRef.current) return;
    const selection = selectionOf(getPresent().nodes, getPresent().edges);
    const step = redoHistory();
    if (step) applyHistoryStep(step, selection, 'redo');
  }, [commitRegistry, getPresent, redoHistory, applyHistoryStep]);

  const publishDiagramReplaced = useCallback(
    (next: EditorSnapshot, cause: 'new' | 'import') => {
      const transactionId = startAction(cause);
      enqueueEvents([
        createEvent(
          'diagram.replaced',
          toDiagramReplacedDetail(next.process, next.nodes, next.edges, bpmnTypeOf),
          cause,
          transactionId,
        ),
      ]);
    },
    [startAction, enqueueEvents],
  );

  /** Runs a host command against the latest state. Pending panel edits are committed first. */
  const runCommand = useCallback(
    (compute: (state: EditorSnapshot) => CommandOutcome): CommandResult => {
      commitRegistry.flushAll();
      const outcome = compute(getPresent());
      if (!outcome.ok) return { ok: false, error: outcome.error };
      commit(outcome.next, { cause: 'host', skipIfUnchanged: true });
      return { ok: true };
    },
    [commitRegistry, getPresent, commit],
  );

  const runSelect = useCallback(
    (ids: Partial<SelectionIds>): CommandResult => {
      commitRegistry.flushAll();
      const outcome = selectIds(getPresent(), ids);
      if (!outcome.ok) return { ok: false, error: outcome.error };
      replaceHistory(outcome.next);
      startAction('host');
      return { ok: true };
    },
    [commitRegistry, getPresent, replaceHistory, startAction],
  );

  const recordChange = useCallback(
    (entry: HostEntryRecord): CommandResult => {
      const cloned = cloneHostEntry(entry);
      if (!cloned) {
        return {
          ok: false,
          error: {
            code: 'not_cloneable',
            message: 'recordChange needs plain data in "before" and "after" (no functions or class instances).',
          },
        };
      }
      commitRegistry.flushAll();
      commit(getPresent(), { cause: 'host', hostEntries: [cloned] });
      return { ok: true };
    },
    [commitRegistry, getPresent, commit],
  );

  const runTransaction = useCallback(
    (fn: () => void) => {
      // A nested call joins the transaction that is already open.
      if (transactionRef.current) {
        fn();
        return;
      }
      commitRegistry.flushAll();
      const transaction: OpenTransaction = {
        id: createTransactionId(),
        baseline: getPresent(),
        pushed: false,
      };
      transactionRef.current = transaction;
      try {
        fn();
      } finally {
        transactionRef.current = null;
        if (transaction.pushed) {
          startAction('host', transaction.id);
          enqueueEvents(
            diffSnapshots(snapshotOf(transaction.baseline), snapshotOf(getPresent()), 'host', transaction.id),
          );
        }
      }
    },
    [commitRegistry, getPresent, startAction, enqueueEvents],
  );

  /** Applies a validated palette document. An invalid one keeps the last valid palette (AC3.2). */
  const applyPaletteResult = useCallback((result: PaletteValidationResult) => {
    if (!result.ok) {
      setPaletteErrors(result.errors);
      return;
    }
    const { config, icons } = splitEmbeddedIcons(result.config);
    // Embedded icons that are not in the library yet are added to it (OQ-10).
    if (icons.length > 0) setCustomIcons((prev) => mergeMissingIcons(prev, icons));
    setPalette(config);
    setPaletteErrors([]);
  }, []);

  const customIconsRef = useRef(customIcons);
  customIconsRef.current = customIcons;

  const loadPalette = useCallback(
    (document: unknown): PaletteLoadResult => {
      const options = { customIconIds: Object.keys(customIconsRef.current) };
      const result =
        typeof document === 'string'
          ? parsePaletteJson(document, options)
          : validatePaletteConfig(document, options);
      applyPaletteResult(result);
      if (!result.ok) return { ok: false, errors: result.errors.map((error) => ({ ...error })) };
      setPaletteDirty(false);
      return { ok: true };
    },
    [applyPaletteResult],
  );

  useImperativeHandle(
    ref,
    () => ({
      subscribe: (type, handler) => bus.subscribe(type, handler),
      getElement: (id) => {
        const node = getPresent().nodes.find((n) => n.id === id);
        return node ? structuredClone(toElementSnapshot(node, bpmnTypeOf)) : null;
      },
      getConnection: (id) => {
        const edge = getPresent().edges.find((e) => e.id === id);
        return edge ? structuredClone(toConnectionSnapshot(edge)) : null;
      },
      getDiagram: () => {
        const state = getPresent();
        return structuredClone(toDiagramReplacedDetail(state.process, state.nodes, state.edges, bpmnTypeOf));
      },
      getSelection: () => selectionOf(getPresent().nodes, getPresent().edges),
      updateElement: (id, patch) => runCommand((state) => updateElement(state, id, patch)),
      updateConnection: (id, patch) => runCommand((state) => updateConnection(state, id, patch)),
      updateProcess: (patch) => runCommand((state) => updateProcess(state, patch)),
      select: runSelect,
      recordChange,
      transaction: runTransaction,
      undo: performUndo,
      redo: performRedo,
      canUndo: canUndoNow,
      canRedo: canRedoNow,
      loadPalette,
    }),
    [
      loadPalette,
      bus,
      getPresent,
      runCommand,
      runSelect,
      recordChange,
      runTransaction,
      performUndo,
      performRedo,
      canUndoNow,
      canRedoNow,
    ],
  );

  const selection = useMemo(() => selectionOf(nodes, edges), [nodes, edges]);
  const selectionKey = `${selection.elementIds.join(',')}|${selection.connectionIds.join(',')}`;
  const lastSelectionRef = useRef<SelectionIds>(selection);
  const lastHistoryFlagsRef = useRef({ canUndo: history.canUndo, canRedo: history.canRedo });

  // selection.changed: once per render in which the selected set differs (R4.2, R4.3).
  useEffect(() => {
    const previous = lastSelectionRef.current;
    if (sameSelection(previous, selection)) return;
    lastSelectionRef.current = selection;
    const { cause, transactionId } = currentActionContext();
    enqueueEvents([
      createEvent('selection.changed', { ...selection, previous }, cause, transactionId),
    ]);
    // `selectionKey` captures every change to `selection`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionKey]);

  // history.changed: the host can enable or disable its own undo and redo controls.
  useEffect(() => {
    const previous = lastHistoryFlagsRef.current;
    if (previous.canUndo === history.canUndo && previous.canRedo === history.canRedo) return;
    lastHistoryFlagsRef.current = { canUndo: history.canUndo, canRedo: history.canRedo };
    const { cause, transactionId } = currentActionContext();
    enqueueEvents([
      createEvent(
        'history.changed',
        { canUndo: history.canUndo, canRedo: history.canRedo },
        cause,
        transactionId,
      ),
    ]);
  }, [history.canUndo, history.canRedo, currentActionContext, enqueueEvents]);

  // Deliver queued events after the diagram commit has rendered (R3.7). A handler that runs a
  // command queues that command's events for the next delivery.
  useEffect(() => {
    const batch = pendingEventsRef.current;
    if (batch.length === 0) return;
    pendingEventsRef.current = [];
    for (const event of batch) {
      bus.publish(event);
    }
  }, [eventFlushTick, bus]);

  // The last action's context applies to the render it caused, not to later user selections.
  useEffect(() => {
    if (actionContextRef.current) actionContextRef.current.consumed = true;
  });

  // Session log and (in development) console subscribers. Host handlers are unfiltered.
  useEffect(() => {
    const unsubLog = bus.subscribe('*', (event) => {
      setEventLog((prev) => appendToLog(prev, event, eventLogSettingsRef.current));
    });

    let unsubConsole: (() => void) | undefined;
    if (import.meta.env.DEV) {
      unsubConsole = bus.subscribe('*', (event) => {
        if (shouldPrintToConsole(event, eventLogSettingsRef.current)) {
          console.log('[canvas-event]', event.type, event);
        }
      });
    }

    return () => {
      unsubLog();
      unsubConsole?.();
    };
  }, [bus]);

  useEffect(() => {
    saveEventLogSettings(eventLogSettings);
  }, [eventLogSettings]);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'error') => {
    setToast({ id: Date.now(), message, tone });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  // A `paletteConfig` prop replaces the palette. Invalid documents keep the last valid palette (AC3.2).
  // Without the prop, the palette is the editor's own saved palette (R3.9, R3.11).
  useEffect(() => {
    if (paletteProp) {
      applyPaletteResult(
        validatePaletteConfig(paletteProp, { customIconIds: Object.keys(customIcons) }),
      );
      return;
    }
    setPalette(loadStoredPalette());
    setPaletteErrors([]);
  }, [paletteProp]);

  useEffect(() => {
    saveCustomIconLibrary(customIcons);
  }, [customIcons]);

  const handleAddCustomIcon = useCallback((icon: CustomIcon) => {
    setCustomIcons((prev) => ({ ...prev, [icon.id]: icon }));
  }, []);

  useEffect(() => {
    if (paletteProp) return;
    try {
      localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(palette));
      // Legacy action templates now live in the palette, so the old key is retired.
      localStorage.removeItem(LEGACY_ACTIONS_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, [palette, paletteProp]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Keyboard shortcuts: Cmd/Ctrl+K, Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z. Only while focus is in the editor.
  useEffect(() => {
    if (!keyboardShortcuts) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as Node | null;
      if (!target || !rootRef.current?.contains(target)) return;

      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }

      if (isTextEntryTarget(target)) return;

      if (!mod) return;

      if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault();
        performUndo();
      } else if (
        (event.key.toLowerCase() === 'z' && event.shiftKey) ||
        event.key.toLowerCase() === 'y'
      ) {
        event.preventDefault();
        performRedo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keyboardShortcuts, performUndo, performRedo]);

  const selectedNode = useMemo(
    () =>
      selection.elementIds.length === 1 && selection.connectionIds.length === 0
        ? (nodes.find((n) => n.id === selection.elementIds[0]) ?? null)
        : null,
    [nodes, selection],
  );

  const selectedEdge = useMemo(
    () =>
      selection.connectionIds.length === 1 && selection.elementIds.length === 0
        ? (edges.find((e) => e.id === selection.connectionIds[0]) ?? null)
        : null,
    [edges, selection],
  );

  const sourceNodeForEdge = useMemo(
    () => (selectedEdge ? nodes.find((n) => n.id === selectedEdge.source) ?? null : null),
    [nodes, selectedEdge],
  );

  const existingIds = useMemo(() => {
    const ids = new Set<string>([process.id]);
    for (const n of nodes) ids.add(n.id);
    for (const e of edges) ids.add(e.id);
    return ids;
  }, [process.id, nodes, edges]);

  const existingHostRefs = useMemo(() => new Set(knownHostRefs.keys()), [knownHostRefs]);

  const violations = useMemo(
    () => validateDiagram(flowToDiagram(process, nodes, edges), { knownHostRefs }),
    [process, nodes, edges, knownHostRefs],
  );

  // Show violation messages on the nodes they belong to. Kept out of history on purpose.
  const renderedNodes = useMemo(() => {
    const messagesByNode = new Map<string, string[]>();
    for (const v of violations) {
      const list = messagesByNode.get(v.elementId) ?? [];
      list.push(v.message);
      messagesByNode.set(v.elementId, list);
    }
    return nodes.map((node) => {
      const messages = messagesByNode.get(node.id);
      if (!messages) return node;
      return { ...node, data: { ...node.data, error: messages.join(' ') } };
    });
  }, [nodes, violations]);

  const setSelection = useCallback(
    (next: SelectionIds) => replaceHistory(applySelection(getPresent(), next)),
    [getPresent, replaceHistory],
  );

  const handleSelectViolation = useCallback(
    (elementId: string) => {
      const state = getPresent();
      if (state.nodes.some((n) => n.id === elementId)) {
        setSelection({ elementIds: [elementId], connectionIds: [] });
        fitView({ nodes: [{ id: elementId }], padding: 0.6, duration: 300 });
      } else if (state.edges.some((e) => e.id === elementId)) {
        setSelection({ elementIds: [], connectionIds: [elementId] });
      }
    },
    [getPresent, setSelection, fitView],
  );

  const handleInsertNodeOnEdge = useCallback(
    (edgeId: string, nodeType: BpmnNodeType, name?: string) => {
      const state = getPresent();
      const targetEdge = state.edges.find((e) => e.id === edgeId);
      if (!targetEdge) return;

      const sourceNode = state.nodes.find((n) => n.id === targetEdge.source);
      const targetNode = state.nodes.find((n) => n.id === targetEdge.target);
      if (!sourceNode || !targetNode) return;

      const midX = Math.round((sourceNode.position.x + targetNode.position.x) / 2);
      const midY = Math.round((sourceNode.position.y + targetNode.position.y) / 2);

      const idsCopy = new Set(existingIds);
      const newModelNode = createNode(nodeType, { x: midX, y: midY }, idsCopy, {
        name: name ?? '',
      });
      idsCopy.add(newModelNode.id);

      // Both ends of a flow share one container (R11.4), so the midpoint is valid in its coordinates.
      const sharedParentId = sourceNode.parentId;
      const flowNode: FlowBpmnNode = {
        id: newModelNode.id,
        type: newModelNode.type,
        position: { x: midX, y: midY },
        data: {
          name: newModelNode.name,
          size: newModelNode.size,
          properties: newModelNode.properties,
        },
        ...(sharedParentId ? { parentId: sharedParentId, extent: 'parent' as const } : {}),
      };

      const secondEdgeId = generateElementId('Flow_', idsCopy);

      const firstEdge: FlowBpmnEdge = {
        ...targetEdge,
        target: flowNode.id,
        data: {
          name: targetEdge.data?.name ?? '',
          conditionExpression: targetEdge.data?.conditionExpression,
          isDefault: targetEdge.data?.isDefault,
        },
      };

      const secondEdge: FlowBpmnEdge = {
        id: secondEdgeId,
        type: 'sequenceFlow',
        source: flowNode.id,
        target: targetEdge.target,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 16,
          height: 16,
        },
        data: {
          name: '',
        },
      };

      const nextEdges = state.edges
        .filter((e) => e.id !== edgeId)
        .concat([firstEdge, secondEdge]);
      const nextNodes = [...state.nodes, flowNode];

      commit(
        applySelection(
          { process: state.process, nodes: nextNodes, edges: nextEdges },
          { elementIds: [flowNode.id], connectionIds: [] },
        ),
      );
    },
    [getPresent, existingIds, commit],
  );

  // Inject edge insertion handler without mutating history
  const renderedEdges = useMemo(
    () =>
      edges.map((edge) => ({
        ...edge,
        data: {
          name: edge.data?.name ?? '',
          ...edge.data,
          onInsertNode: handleInsertNodeOnEdge,
        },
      })),
    [edges, handleInsertNodeOnEdge],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<FlowBpmnNode>[]) => {
      const state = getPresent();
      const hasRemove = changes.some((c) => c.type === 'remove');
      let nextNodes = applyNodeChanges(changes, state.nodes);

      // A resized frame keeps its new size in the data, as the model stores it.
      const resized = new Map<string, { width: number; height: number }>();
      for (const change of changes) {
        if (change.type === 'dimensions' && change.dimensions) {
          resized.set(change.id, change.dimensions);
        }
      }
      if (resized.size > 0) {
        nextNodes = nextNodes.map((node) => {
          const dims = resized.get(node.id);
          if (!dims || node.type !== 'subProcess') return node;
          return {
            ...node,
            width: dims.width,
            height: dims.height,
            data: { ...node.data, size: { width: dims.width, height: dims.height } },
          };
        });
      }

      // Removing a frame removes its children too. Drop any child left without its frame.
      const remainingIds = new Set(nextNodes.map((n) => n.id));
      nextNodes = sortParentsFirst(
        nextNodes.filter((n) => !n.parentId || remainingIds.has(n.parentId)),
      );
      const keptIds = new Set(nextNodes.map((n) => n.id));

      const movedIds = new Set(changes.filter((c) => c.type === 'position').map((c) => c.id));
      // Moving a frame also moves its children, so their edges get new routes too.
      for (const node of nextNodes) {
        if (node.parentId && movedIds.has(node.parentId)) movedIds.add(node.id);
      }
      let nextEdges =
        movedIds.size > 0
          ? state.edges.map((edge) =>
              movedIds.has(edge.source) || movedIds.has(edge.target)
                ? {
                    ...edge,
                    data: {
                      name: edge.data?.name ?? '',
                      ...edge.data,
                      waypoints: undefined,
                    },
                  }
                : edge,
            )
          : state.edges;

      if (hasRemove) {
        nextEdges = nextEdges.filter((e) => keptIds.has(e.source) && keptIds.has(e.target));
        stageRemoval({ process: state.process, nodes: nextNodes, edges: nextEdges });
      } else {
        replaceHistory({ process: state.process, nodes: nextNodes, edges: nextEdges });
      }
    },
    [getPresent, replaceHistory, stageRemoval],
  );

  const onNodeDragStart = useCallback(() => {
    dragBaselineRef.current = getPresent();
  }, [getPresent]);

  /**
   * Dropping an element onto a frame makes it a child of that frame (AC11.1). Dragging a
   * child out is blocked by its parent extent, so only the "move into a frame" case runs here.
   */
  const onNodeDragStop = useCallback(
    (_event: unknown, dragged: FlowBpmnNode) => {
      const state = getPresent();
      const baseline = dragBaselineRef.current ?? state;
      dragBaselineRef.current = null;
      const { nodes: currentNodes, edges: currentEdges } = state;

      const current = currentNodes.find((n) => n.id === dragged.id) ?? dragged;
      if (current.type === 'subProcess') {
        commit(state, { baseline, skipIfUnchanged: true });
        return;
      }

      const byId = new Map(currentNodes.map((n) => [n.id, n]));
      const absolute = absolutePositionOf(current, byId);
      const frames = currentNodes
        .filter((n) => n.type === 'subProcess')
        .map((frame) => ({
          id: frame.id,
          position: absolutePositionOf(frame, byId),
          size: frame.data.size,
        }));

      const size = current.data.size;
      const center = { x: absolute.x + size.width / 2, y: absolute.y + size.height / 2 };
      const targetFrameId = findContainingFrame(center, frames, current.id);

      if ((current.parentId ?? undefined) === targetFrameId) {
        commit(state, { baseline, skipIfUnchanged: true });
        return;
      }

      const nextNodes = currentNodes.map((node): FlowBpmnNode => {
        if (node.id !== current.id) return node;
        const next: FlowBpmnNode = { ...node, position: absolute };
        delete next.parentId;
        delete next.extent;
        if (targetFrameId) {
          const frame = frames.find((f) => f.id === targetFrameId);
          if (frame) {
            next.parentId = targetFrameId;
            next.extent = 'parent';
            next.position = { x: absolute.x - frame.position.x, y: absolute.y - frame.position.y };
          }
        }
        return next;
      });

      // The moved element changed its coordinate space, so its flows need new routes.
      const nextEdges = currentEdges.map((edge) =>
        edge.source === current.id || edge.target === current.id
          ? { ...edge, data: { name: edge.data?.name ?? '', ...edge.data, waypoints: undefined } }
          : edge,
      );

      commit(
        { process: state.process, nodes: sortParentsFirst(nextNodes), edges: nextEdges },
        { baseline, skipIfUnchanged: true },
      );
    },
    [getPresent, commit],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange<FlowBpmnEdge>[]) => {
      const state = getPresent();
      const hasRemove = changes.some((c) => c.type === 'remove');
      const nextEdges = applyEdgeChanges(changes, state.edges);
      const next = { process: state.process, nodes: state.nodes, edges: nextEdges };
      if (hasRemove) {
        stageRemoval(next);
      } else {
        replaceHistory(next);
      }
    },
    [getPresent, replaceHistory, stageRemoval],
  );

  const isValidConnection: IsValidConnection<FlowBpmnEdge> = useCallback(
    (connection) => {
      const source = nodes.find((n) => n.id === connection.source);
      const target = nodes.find((n) => n.id === connection.target);
      if (!source || !target) return false;

      const toModelNode = (n: FlowBpmnNode): BpmnNode => ({
        id: n.id,
        type: (n.type ?? 'serviceTask') as BpmnNodeType,
        name: n.data.name,
        position: n.position,
        size: n.data.size,
        properties: n.data.properties,
        ...(n.parentId ? { parentId: n.parentId } : {}),
      });

      const result = validateConnection(toModelNode(source), toModelNode(target), edges);
      rejectionReason.current = result.valid ? null : (result.reason ?? null);
      return result.valid;
    },
    [nodes, edges],
  );

  const onConnectEnd: OnConnectEnd = useCallback(
    (_event, connectionState) => {
      const reason = rejectionReason.current;
      rejectionReason.current = null;
      if (connectionState.isValid === false && connectionState.toNode && reason) {
        showToast(reason, 'error');
      }
    },
    [showToast],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      if (!isValidConnection(connection)) return;

      const state = getPresent();
      const id = generateElementId('Flow_', existingIds);
      const newEdge: FlowBpmnEdge = {
        id,
        type: 'sequenceFlow',
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle,
        targetHandle: connection.targetHandle,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 16,
          height: 16,
        },
        data: {
          name: '',
        },
      };

      commit(
        applySelection(
          { process: state.process, nodes: state.nodes, edges: [...state.edges, newEdge] },
          { elementIds: [], connectionIds: [id] },
        ),
      );
    },
    [existingIds, isValidConnection, getPresent, commit],
  );

  const addNodeAtPosition = useCallback(
    (
      nodeType: BpmnNodeType,
      rawPos: { x: number; y: number },
      options: { name?: string; accentColor?: string; hostRef?: string } = {},
    ) => {
      const { name, accentColor, hostRef } = options;
      const state = getPresent();
      const snappedPosition = snapToGrid
        ? {
            x: Math.round(rawPos.x / 20) * 20,
            y: Math.round(rawPos.y / 20) * 20,
          }
        : rawPos;

      const byId = new Map(state.nodes.map((n) => [n.id, n]));
      const frames = state.nodes
        .filter((n) => n.type === 'subProcess')
        .map((frame) => ({
          id: frame.id,
          position: absolutePositionOf(frame, byId),
          size: frame.data.size,
        }));
      const containingFrameId = findContainingFrame(snappedPosition, frames);
      // The palette entry's color and host ref belong to the element the user dropped.
      const withPaletteData = <T extends FlowBpmnNode>(flowNode: T): T => ({
        ...flowNode,
        data: {
          ...flowNode.data,
          ...(accentColor ? { accentColor } : {}),
          ...(hostRef ? { hostRef } : {}),
        },
      });

      if (nodeType === 'subProcess') {
        // Frames are top-level only, so one cannot be dropped inside another.
        if (containingFrameId) {
          showToast('An inline sub-process cannot be placed inside another one.', 'warning');
          return;
        }
        const modelNodes = createSubProcessNodes(snappedPosition, existingIds, name ?? '');
        const frameNode = modelNodes[0];
        const flowNodes = modelNodes.map((modelNode) => {
          const flowNode = toFlowNode(modelNode, modelNode.parentId ? frameNode.position : undefined);
          // Only the frame carries the palette data; its default start/end keep type accents.
          return modelNode.id === frameNode.id ? withPaletteData(flowNode) : flowNode;
        });
        commit(
          applySelection(
            { process: state.process, nodes: [...state.nodes, ...flowNodes], edges: state.edges },
            { elementIds: [frameNode.id], connectionIds: [] },
          ),
        );
        return;
      }

      const modelNode = createNode(nodeType, snappedPosition, existingIds, {
        name: name ?? '',
        ...(containingFrameId ? { parentId: containingFrameId } : {}),
      });
      const parentPosition = containingFrameId
        ? frames.find((f) => f.id === containingFrameId)?.position
        : undefined;
      const flowNode = withPaletteData(toFlowNode(modelNode, parentPosition));

      commit(
        applySelection(
          { process: state.process, nodes: [...state.nodes, flowNode], edges: state.edges },
          { elementIds: [flowNode.id], connectionIds: [] },
        ),
      );
    },
    [snapToGrid, existingIds, getPresent, showToast, commit],
  );

  const handleQuickAddNode = useCallback(
    (element: ResolvedPaletteElement) => {
      const center = screenToFlowPosition({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      });
      addNodeAtPosition(
        element.nodeType,
        {
          x: center.x - 100 + (nodes.length % 4) * 24,
          y: center.y - 30 + (nodes.length % 4) * 24,
        },
        { name: element.defaultName, accentColor: element.color, hostRef: element.hostRef },
      );
    },
    [screenToFlowPosition, addNodeAtPosition, nodes.length],
  );

  const addTargetFolder = addTargetFolderId ? findPaletteFolder(palette, addTargetFolderId) : undefined;
  const defaultAddFolderId = palette.categories.find((c) => c.id === ACTIONS_FOLDER_ID)?.id ?? palette.categories[0]?.id;

  const openAddElement = useCallback((folderId: string | undefined) => {
    if (folderId) setAddTargetFolderId(folderId);
  }, []);

  const handleAddElement = useCallback(
    ({ name, type, icon, hostRef }: AddElementPayload) => {
      const folderId = addTargetFolderId;
      const converter = getConverterByNodeType(type);
      if (!folderId || !converter) return;
      setPalette((prev) =>
        addElementToFolder(prev, folderId, {
          id: createUniquePaletteId(`element-${Date.now().toString(36)}`, collectPaletteIds(prev)),
          label: name,
          bpmnType: converter.bpmnType,
          ...(converter.eventDefinition ? { eventDefinition: converter.eventDefinition } : {}),
          icon,
          defaultName: name,
          ...(hostRef ? { hostRef } : {}),
        }),
      );
      setPaletteDirty(true);
    },
    [addTargetFolderId],
  );

  const handleAddCategory = useCallback(({ label, icon, color }: AddCategoryPayload) => {
    setPalette((prev) => {
      const existing = collectPaletteIds(prev);
      const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'category';
      const folder: PaletteFolder = {
        id: createUniquePaletteId(slug, existing),
        label,
        icon,
        color,
        children: [],
      };
      return { ...prev, categories: [...prev.categories, folder] };
    });
    setPaletteDirty(true);
  }, []);

  const handleRemovePaletteElement = useCallback((elementId: string) => {
    setPalette((prev) => removePaletteNode(prev, elementId));
    setPaletteDirty(true);
  }, []);

  const handleExportPalette = useCallback(() => {
    // The document embeds every custom icon it uses, so it works on another machine (OQ-10).
    const document = buildPaletteDocument(palette, customIcons);
    downloadFile('palette.json', `${JSON.stringify(document, null, 2)}\n`, 'application/json');
    setPaletteDirty(false);
  }, [palette, customIcons]);

  const handleImportPalette = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      if (loadPalette(await file.text()).ok) showToast('Palette imported.', 'info');
    },
    [showToast, loadPalette],
  );

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      const nodeType = event.dataTransfer.getData('application/bpmn-node-type') as BpmnNodeType;
      if (!nodeType) return;

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      addNodeAtPosition(nodeType, position, {
        name: event.dataTransfer.getData('application/bpmn-node-name') || undefined,
        accentColor: event.dataTransfer.getData('application/bpmn-node-color') || undefined,
        hostRef: event.dataTransfer.getData('application/bpmn-host-ref') || undefined,
      });
    },
    [screenToFlowPosition, addNodeAtPosition],
  );

  /** Applies a panel edit. Invalid edits are already blocked by the panel, so errors are ignored. */
  const applyPanelEdit = useCallback(
    (compute: (state: EditorSnapshot) => CommandOutcome) => {
      const outcome = compute(getPresent());
      if (outcome.ok) commit(outcome.next, { skipIfUnchanged: true });
    },
    [getPresent, commit],
  );

  const handleUpdateProcess = useCallback(
    (patch: ProcessPatch) => applyPanelEdit((state) => updateProcess(state, patch)),
    [applyPanelEdit],
  );

  const handleUpdateNode = useCallback(
    (nodeId: string, patch: ElementPatch) =>
      applyPanelEdit((state) => updateElement(state, nodeId, patch)),
    [applyPanelEdit],
  );

  const handleUpdateEdge = useCallback(
    (edgeId: string, patch: ConnectionPatch) =>
      applyPanelEdit((state) => updateConnection(state, edgeId, patch)),
    [applyPanelEdit],
  );

  const handleDeleteSelected = useCallback(() => {
    const state = getPresent();
    const current = selectionOf(state.nodes, state.edges);
    if (current.elementIds.length === 0 && current.connectionIds.length === 0) return;
    // Match keyboard delete: removing a frame also removes its children.
    const removedNodeIds = new Set(current.elementIds);
    let nextNodes = state.nodes.filter((n) => !removedNodeIds.has(n.id));
    const remainingIds = new Set(nextNodes.map((n) => n.id));
    nextNodes = sortParentsFirst(
      nextNodes.filter((n) => !n.parentId || remainingIds.has(n.parentId)),
    );
    const keptIds = new Set(nextNodes.map((n) => n.id));
    const removedEdgeIds = new Set(current.connectionIds);
    const nextEdges = state.edges.filter(
      (e) => !removedEdgeIds.has(e.id) && keptIds.has(e.source) && keptIds.has(e.target),
    );
    commit({ process: state.process, nodes: nextNodes, edges: nextEdges });
  }, [getPresent, commit]);

  const replaceDiagram = useCallback(
    (diagram: BpmnDiagram, cause: 'new' | 'import') => {
      commitRegistry.flushAll();
      const { nodes: nextNodes, edges: nextEdges } = diagramToFlow(diagram);
      const next: EditorSnapshot = {
        process: diagram.process,
        nodes: applyHostRefAccents(nextNodes, colorByHostRef),
        edges: nextEdges,
      };
      resetHistory(next);
      publishDiagramReplaced(next, cause);
    },
    [commitRegistry, colorByHostRef, resetHistory, publishDiagramReplaced],
  );

  const handleNew = useCallback(() => {
    setErrorMessage(null);
    replaceDiagram(createEmptyDiagram(), 'new');
    requestAnimationFrame(() => fitView({ padding: 0.3, duration: 250 }));
  }, [replaceDiagram, fitView]);

  const handleImportXml = useCallback(
    async (xml: string) => {
      try {
        setErrorMessage(null);
        const diagram = await importBpmnXml(xml);
        replaceDiagram(diagram, 'import');
        requestAnimationFrame(() => fitView({ padding: 0.25, duration: 300 }));
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to import BPMN XML.');
      }
    },
    [replaceDiagram, fitView],
  );

  const handleExportXml = useCallback(async () => {
    try {
      setErrorMessage(null);
      commitRegistry.flushAll();
      const state = getPresent();
      const diagram = flowToDiagram(state.process, state.nodes, state.edges);
      const xml = await exportBpmnXml(diagram);
      const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${state.process.id || 'process'}.bpmn`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Export is never blocked by validation, but the user is told about open issues.
      if (violations.length > 0) {
        showToast(
          `Exported with ${violations.length} validation issue${violations.length === 1 ? '' : 's'}. Open Validate to review.`,
          'warning',
        );
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to export BPMN XML.');
    }
  }, [commitRegistry, getPresent, violations, showToast]);

  return (
    <CommitRegistryContext.Provider value={commitRegistry}>
    <div
      ref={rootRef}
      className="flex h-screen w-screen flex-col bg-[var(--canvas-bg)] text-[var(--text-primary)]"
    >
      <Toolbar
        processName={process.name}
        darkMode={darkMode}
        onRenameProcess={(name) => handleUpdateProcess({ name })}
        onNew={handleNew}
        onImportXml={handleImportXml}
        onExportXml={handleExportXml}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        violationCount={violations.length}
        validationOpen={validationOpen}
        onToggleValidation={() => setValidationOpen((v) => !v)}
        eventLogOpen={eventLogOpen}
        eventLogCount={eventLog.length}
        onToggleEventLog={() => setEventLogOpen((v) => !v)}
      />

      {errorMessage && (
        <div className="flex items-center justify-between border-b border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-2 text-xs text-[var(--danger)]">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="cursor-pointer font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <Palette
          categories={paletteTree}
          library={customIcons}
          onAddNode={handleQuickAddNode}
          onOpenAddElement={openAddElement}
          onOpenAddCategory={() => setAddCategoryOpen(true)}
          onRemoveElement={handleRemovePaletteElement}
          onImportPalette={() => paletteFileInput.current?.click()}
          onExportPalette={handleExportPalette}
          paletteDirty={paletteDirty}
          errors={paletteErrors}
          onDismissErrors={() => setPaletteErrors([])}
        />

        <main className="relative flex-1" onDrop={onDrop} onDragOver={onDragOver}>
          <ReactFlow<FlowBpmnNode, FlowBpmnEdge>
            nodes={renderedNodes}
            edges={renderedEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStart={onNodeDragStart}
            onNodeDragStop={onNodeDragStop}
            onConnect={onConnect}
            onConnectEnd={onConnectEnd}
            isValidConnection={isValidConnection}
            snapToGrid={snapToGrid}
            snapGrid={[20, 20]}
            deleteKeyCode={['Backspace', 'Delete']}
            fitView
            fitViewOptions={{ padding: 0.25, duration: 250 }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1.25}
              color="var(--canvas-dot)"
            />

            <Panel position="bottom-left" className="!m-4">
              <CanvasControls
                canUndo={history.canUndo}
                canRedo={history.canRedo}
                snapToGrid={snapToGrid}
                onZoomIn={() => zoomIn({ duration: 200 })}
                onZoomOut={() => zoomOut({ duration: 200 })}
                onFitView={() => fitView({ padding: 0.25, duration: 300 })}
                onToggleSnapToGrid={() => setSnapToGrid((v) => !v)}
                onUndo={performUndo}
                onRedo={performRedo}
              />
            </Panel>

            <MiniMap
              pannable
              zoomable
              className="!m-4"
              nodeColor={(node) =>
                nodeAccentColor((node.data ?? {}) as BpmnNodeData, node.type)
              }
              maskColor={darkMode ? 'rgba(9, 9, 11, 0.72)' : 'rgba(250, 250, 250, 0.72)'}
            />
          </ReactFlow>

          <EventLogPanel
            open={eventLogOpen}
            entries={eventLog}
            settings={eventLogSettings}
            onClose={() => setEventLogOpen(false)}
            onClear={() => setEventLog([])}
            onSettingsChange={setEventLogSettings}
          />

          <ValidationPanel
            open={validationOpen}
            violations={violations}
            onClose={() => setValidationOpen(false)}
            onSelect={handleSelectViolation}
          />
        </main>

        {formMode === 'schema' && (
          <PropertiesPanel
            process={process}
            selectedNode={selectedNode}
            selectedEdge={selectedEdge}
            sourceNodeForEdge={sourceNodeForEdge}
            existingIds={existingIds}
            onUpdateProcess={handleUpdateProcess}
            onUpdateNode={handleUpdateNode}
            onUpdateEdge={handleUpdateEdge}
            onDeleteSelected={handleDeleteSelected}
            onClose={() => setSelection(NO_SELECTION)}
          />
        )}
      </div>

      <Toast toast={toast} onDismiss={dismissToast} />

      <CommandPalette
        open={commandOpen}
        darkMode={darkMode}
        elements={paletteElements}
        library={customIcons}
        onClose={() => setCommandOpen(false)}
        onAddNode={handleQuickAddNode}
        onOpenCreateAction={() => openAddElement(defaultAddFolderId)}
        onFitView={() => fitView({ padding: 0.25, duration: 300 })}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
      />

      <AddElementModal
        open={addTargetFolderId !== null}
        folderLabel={addTargetFolder?.label ?? 'palette'}
        defaultType={addTargetFolderId === 'inputs' ? 'userTask' : 'serviceTask'}
        library={customIcons}
        existingHostRefs={existingHostRefs}
        onAddCustomIcon={handleAddCustomIcon}
        onClose={() => setAddTargetFolderId(null)}
        onConfirm={handleAddElement}
      />

      <AddCategoryModal
        open={addCategoryOpen}
        library={customIcons}
        onAddCustomIcon={handleAddCustomIcon}
        onClose={() => setAddCategoryOpen(false)}
        onConfirm={handleAddCategory}
      />

      <input
        ref={paletteFileInput}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportPalette}
      />
    </div>
    </CommitRegistryContext.Provider>
  );
},
);

export interface BpmnEditorProps {
  /**
   * Palette document (Story 3). When omitted, the editor uses its own saved palette,
   * which starts from the built-in default.
   */
  paletteConfig?: PaletteConfig;
  /**
   * `schema`: the editor shows its properties panel. `host`: the panel is off and the host
   * edits element data through the handle commands. Default `schema`.
   */
  formMode?: 'schema' | 'host';
  /** When false, the editor registers no keyboard shortcuts. Default true. */
  keyboardShortcuts?: boolean;
}

export const BpmnEditor = forwardRef<BpmnEditorHandle, BpmnEditorProps>(
  function BpmnEditor(props, ref) {
    return (
      <ReactFlowProvider>
        <BpmnEditorInner ref={ref} {...props} />
      </ReactFlowProvider>
    );
  },
);
