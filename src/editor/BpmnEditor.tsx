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
  useStoreApi,
  type Connection,
  type EdgeChange,
  type IsValidConnection,
  type NodeChange,
  type OnConnectEnd,
} from '@xyflow/react';
import { EDITOR_ROOT_CLASS, isEventForEditor, useEditorActivity } from './keyboardScope';
import { captureDiagramSvg } from './exportSvg';
import { resolveEditorUi, type EditorUiConfig } from './uiConfig';
import { resolveEditorActions, toActionDetail, toElementActionDetail, type EditorActions, type ResolvedEditorAction } from './hostActions';
import {
  checkHostErrors,
  checkMessages,
  followHostErrors,
  hostViolations,
  NO_HOST_ERRORS,
  withElementErrors,
  withWorkflowErrors,
  type HostErrors,
} from './hostErrors';
import {
  checkElementFields,
  checkFieldErrors,
  fieldViolations,
  fieldsOf,
  NO_HOST_FIELDS,
  paletteFieldsOf,
  withElementFields,
  withFieldErrors,
  type HostFields,
  type PaletteFields,
} from './elementFields';
import {
  actionsOf,
  checkElementActionsCommand,
  currentIdOf,
  NO_HOST_ACTIONS,
  paletteActionsOf,
  withElementActions,
} from './elementActions';
import {
  checkElementStateCommand,
  NO_HOST_STATES,
  resolveElementStates,
  statesOf,
  withElementState,
  type ElementState,
} from './elementStates';
import { ElementStatesContext, type ElementStatesView } from './elementStatesContext';
import {
  checkCanvasMode,
  checkConnectionOnPath,
  checkElementExecution,
  EMPTY_EXECUTION_STORE,
  followExecutionStore,
  isCanvasMode,
  overlayFromStore,
  parseExecutionOverlay,
  parseWorkflowExecution,
  readOnlyError,
  storeFromOverlay,
  withConnectionOnPath,
  withElementExecution,
  withWorkflowExecution,
  type CanvasMode,
  type ElementExecution,
  type ExecutionOverlay,
  type ExecutionStore,
  type WorkflowExecution,
} from './executionOverlay';
import { ExecutionContext, type ExecutionView } from './executionContext';
import { WorkflowExecutionBadge } from './WorkflowExecutionBadge';
import { ElementActionsContext, type ElementActionsMenu } from './elementActionsContext';
import { checkFieldLinks, linkedFields, NO_HOST_LINKS, withFieldLinks } from './fieldLinks';
import { FieldsContext, type FieldsActions, type OpenFields, type SelectedField } from './fieldsContext';
import {
  buildValidation,
  createChangeQueue,
  sameValidation,
  type ChangeHandler,
  type DiagramValidation,
} from './validationState';
import { GatewayModeContext } from './gatewayModeContext';
import { AddConnectedElementMenu } from './AddConnectedElementMenu';
import { canFollow, connectableTree, offeredAfter, placeConnectedElement, renderedSize, type Box } from './connectedElement';
import { CONNECT_DRAG_THRESHOLD, ConnectHandleContext, type ConnectHandleActions, type ConnectSource } from './connectHandleContext';
import { FlowActionsContext, type FlowActions } from './flowActionsContext';
import { exportBpmnXml, getConverterByNodeType, importBpmnXml, type ExtensionNamespace } from '@/bpmn';
import {
  ACTIONS_FOLDER_ID,
  addElementToFolder,
  addRevision2Elements,
  addRevision3Elements,
  addRevision4Elements,
  addRevision5Elements,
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
  type ElementAction,
  type ResolvedElementAction,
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
  canBeDefaultFlow,
  countFlows,
  createEmptyDiagram,
  DEFAULT_VALIDATION_CONFIG,
  hasGatewayMode,
  isGatewayMode,
  resolveGatewayMode,
  validateValidationConfig,
  type ElementFields,
  type FieldErrors,
  type FieldLinks,
  type FieldRef,
  type GatewayMode,
  type ResolvedValidationConfig,
  type ValidationConfig,
  type ValidationConfigError,
  type ValidationViolation,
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
  type EditorMenu,
  type CanvasEventCause,
  type CanvasEventHandler,
  type CanvasEventType,
  type ConnectionSnapshot,
  type DiagramReplacedDetail,
  type ElementFieldClickedDetail,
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
} from './commands';
import type { CommandResult, ConnectionPatch, ElementPatch, ProcessPatch } from './commandTypes';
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
  centerOfNode,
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
import { ValidationPanel, WorkflowErrorsIndicator } from './ValidationPanel';
import type { BpmnNodeData, EditorSnapshot, FlowBpmnEdge, FlowBpmnNode } from './types';
import { useHistory } from './useHistory';

/** A host change recorded in the editor's undo timeline. */
export type HostHistoryEntry = HostEntryRecord;

export type PaletteLoadResult = { ok: true } | { ok: false; errors: PaletteValidationError[] };

export type ValidationConfigLoadResult = { ok: true } | { ok: false; errors: ValidationConfigError[] };

export interface BpmnEditorHandle {
  subscribe(type: CanvasEventType | '*', handler: CanvasEventHandler): () => void;
  /** Delivers each change as one notification with all of its events and the resulting validation state. */
  subscribeToChanges(handler: ChangeHandler): () => void;
  /** Validation state of the workflow and of every element. */
  getValidationState(): DiagramValidation;

  getElement(id: string): ElementSnapshot | null;
  getConnection(id: string): ConnectionSnapshot | null;
  getDiagram(): DiagramReplacedDetail;
  getSelection(): SelectionIds;

  updateElement(id: string, patch: ElementPatch): CommandResult;
  updateConnection(id: string, patch: ConnectionPatch): CommandResult;
  updateProcess(patch: ProcessPatch): CommandResult;
  select(ids: Partial<SelectionIds>): CommandResult;
  /**
   * Marks an element invalid with these messages, replacing the ones set before. An empty
   * array clears them. Not an undo step, and not saved in the BPMN file.
   */
  setElementErrors(id: string, errors: string[]): CommandResult;
  /** Like `setElementErrors`, for errors that belong to the whole workflow. */
  setWorkflowErrors(errors: string[]): CommandResult;
  /**
   * Replaces the input and output fields of one element. `{}` shows none and `null` returns to
   * the fields of its palette entry. Not an undo step, and not saved in the BPMN file.
   */
  setElementFields(id: string, fields: ElementFields | null): CommandResult;
  /**
   * Marks fields of one element invalid, replacing the field errors set before. `{}` clears
   * them. They also count as errors of the element.
   */
  setFieldErrors(id: string, errors: FieldErrors): CommandResult;
  /**
   * Replaces the links from the inputs of one element to outputs of other elements. `{}` clears
   * them. Selecting either end in the field list highlights the linked elements. Not an undo
   * step, and not saved in the BPMN file.
   */
  setFieldLinks(id: string, links: FieldLinks): CommandResult;
  /**
   * Replaces the custom actions in the menu of one element. `[]` leaves only the built-in ones
   * and `null` returns to the actions of its palette entry. Not an undo step, and not saved in
   * the BPMN file.
   */
  setElementActions(id: string, actions: ElementAction[] | null): CommandResult;
  /**
   * Shows the badge of a state declared in `elementStates` on one element. Not an undo step,
   * and not saved in the BPMN file.
   */
  addElementState(id: string, stateId: string): CommandResult;
  /** Hides the badge of that state on the element. */
  removeElementState(id: string, stateId: string): CommandResult;
  /** Centers the view on an element and keeps the current zoom. */
  scrollToElement(id: string): CommandResult;

  /** Replaces the diagram with an empty one and clears the undo timeline. */
  newDiagram(): void;
  /** Replaces the diagram with BPMN XML. Invalid XML leaves the current diagram unchanged. */
  importDiagram(xml: string): Promise<CommandResult>;
  /** Returns the diagram as BPMN XML. */
  exportDiagram(): Promise<string>;
  /**
   * Returns an SVG image of the workflow. Every element is included and the diagram is
   * centered in the image. The current canvas pan and zoom are not changed.
   */
  exportSvg(): Promise<string>;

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
  /**
   * Replaces the validation configuration with an object or a JSON string. Null restores the
   * defaults. An invalid configuration keeps the current one and returns the errors.
   */
  loadValidationConfig(config: ValidationConfig | string | null): ValidationConfigLoadResult;

  /** Switches between editor and execution mode. Overlay data is kept. */
  setMode(mode: CanvasMode): CommandResult;
  getMode(): CanvasMode;
  /** Sets the workflow execution state and optional label. Null clears it. Not an undo step. */
  setWorkflowExecution(value: WorkflowExecution | null): CommandResult;
  /** Replaces the execution overlay of one element. Null clears it. Not an undo step. */
  setElementExecution(id: string, value: ElementExecution | null): CommandResult;
  /** Marks a sequence flow as taken, or clears that mark. Not an undo step. */
  setConnectionOnPath(id: string, onPath: boolean): CommandResult;
  /** Replaces the whole execution overlay. Null clears it. Not an undo step. */
  setExecutionOverlay(overlay: ExecutionOverlay | null): CommandResult;
  getExecutionOverlay(): ExecutionOverlay;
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

  const builtIn = createDefaultPalette();
  let upgraded = revision < 2 ? addRevision2Elements(saved, builtIn) : saved;
  if (revision < 3) upgraded = addRevision3Elements(upgraded, builtIn);
  if (revision < 4) upgraded = addRevision4Elements(upgraded, builtIn);
  upgraded = addRevision5Elements(upgraded, builtIn);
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
      const result = parsePaletteJson(raw, { customIconIds: Object.keys(loadCustomIconLibrary()) });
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

function knownHostRefsOf(elements: ResolvedPaletteElement[]): Map<string, BpmnNodeType> {
  const map = new Map<string, BpmnNodeType>();
  for (const element of elements) {
    if (element.hostRef) map.set(element.hostRef, element.nodeType);
  }
  return map;
}

interface ValidationInputs {
  knownHostRefs: Map<string, BpmnNodeType>;
  paletteFields: PaletteFields;
  config: ResolvedValidationConfig;
}

function violationsOf(state: EditorSnapshot, inputs: ValidationInputs, hostErrors: HostErrors): ValidationViolation[] {
  return [
    ...validateDiagram(flowToDiagram(state.process, state.nodes, state.edges), inputs),
    ...hostViolations(hostErrors, state.nodes.map((n) => n.id)),
    ...fieldViolations(state.nodes, inputs.paletteFields, hostErrors.fields ?? NO_HOST_FIELDS),
  ];
}

function validationOf(state: EditorSnapshot, inputs: ValidationInputs, hostErrors: HostErrors): DiagramValidation {
  return buildValidation(violationsOf(state, inputs, hostErrors), state.nodes.map((n) => n.id));
}

function gatewayModeOf(node: FlowBpmnNode | null, counts: ReturnType<typeof countFlows>): GatewayMode | null {
  if (!node || !hasGatewayMode(node.type)) return null;
  return resolveGatewayMode(node.data.properties, counts.incoming(node.id), counts.outgoing(node.id));
}

function createFlowEdge(id: string, source: string, target: string, sourceHandle?: string | null, targetHandle?: string | null): FlowBpmnEdge {
  return {
    id,
    type: 'sequenceFlow',
    source,
    target,
    sourceHandle,
    targetHandle,
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
    data: { name: '' },
  };
}

function newNodeProperties(type: BpmnNodeType, mode?: GatewayMode) {
  return hasGatewayMode(type) ? { properties: { gatewayMode: mode ?? 'fork' } } : {};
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
  /** Host errors or the configuration changed inside the transaction. */
  validationChanged?: boolean;
}

const BpmnEditorInner = forwardRef<BpmnEditorHandle, BpmnEditorProps>(
  function BpmnEditorInner(
    { paletteConfig: paletteProp, validationConfig: validationProp, onValidationConfigError, formMode = 'schema', keyboardShortcuts = true, ui: uiProp, actions: actionsProp, extensionNamespace, elementStates: statesProp, mode: modeProp = 'editor' },
    ref,
  ) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLElement>(null);
  const editorActive = useEditorActivity(rootRef);
  const flowStore = useStoreApi<FlowBpmnNode, FlowBpmnEdge>();
  const { screenToFlowPosition, fitView, zoomIn, zoomOut, setCenter, getZoom, getNodes, getNodesBounds, deleteElements } = useReactFlow<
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
  const ui = useMemo(() => resolveEditorUi(uiProp), [uiProp]);
  const actions = useMemo(() => resolveEditorActions(actionsProp), [actionsProp]);
  const stateCatalog = useMemo(() => resolveElementStates(statesProp), [statesProp]);
  const stateCatalogRef = useRef(stateCatalog);
  stateCatalogRef.current = stateCatalog;
  // Read when importing or exporting, where an invalid value is reported as an error.
  const extensionNamespaceRef = useRef(extensionNamespace);
  extensionNamespaceRef.current = extensionNamespace;
  const [commandOpen, setCommandOpen] = useState(false);
  /** The plus button whose element menu is open. */
  const [connectMenu, setConnectMenu] = useState<{ source: ConnectSource; anchor: HTMLElement } | null>(null);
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
  const [hostErrors, setHostErrorsState] = useState<HostErrors>(NO_HOST_ERRORS);
  const hostErrorsRef = useRef<HostErrors>(NO_HOST_ERRORS);
  const [mode, setModeState] = useState<CanvasMode>(() => (isCanvasMode(modeProp) ? modeProp : 'editor'));
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [executionStore, setExecutionStoreState] = useState<ExecutionStore>(EMPTY_EXECUTION_STORE);
  const executionStoreRef = useRef<ExecutionStore>(EMPTY_EXECUTION_STORE);
  const execution = mode === 'execution';

  const colorByHostRef = useMemo(() => {
    const map = new Map<string, string>();
    for (const element of paletteElements) {
      if (element.hostRef) map.set(element.hostRef, element.color);
    }
    return map;
  }, [paletteElements]);

  const knownHostRefs = useMemo(() => knownHostRefsOf(paletteElements), [paletteElements]);
  const paletteFields = useMemo(() => paletteFieldsOf(paletteElements), [paletteElements]);
  const paletteActions = useMemo(() => paletteActionsOf(paletteElements), [paletteElements]);
  const [openFields, setOpenFields] = useState<OpenFields | null>(null);
  // Tied to one opening of the list, so closing or reopening it drops the selection.
  const [fieldSelection, setFieldSelection] = useState<{ open: OpenFields; field: FieldRef } | null>(null);

  const [initialValidation] = useState(() => validateValidationConfig(validationProp));
  const [validationConfig, setValidationConfig] = useState<ResolvedValidationConfig>(
    initialValidation.ok ? initialValidation.resolved : DEFAULT_VALIDATION_CONFIG,
  );
  /** Latest inputs, so several changes in one tick each validate against the right ones. */
  const validationInputsRef = useRef<ValidationInputs>({ knownHostRefs, paletteFields, config: validationConfig });
  const [changes] = useState(() =>
    createChangeQueue(() => validationOf(getPresent(), validationInputsRef.current, hostErrorsRef.current)),
  );

  /** Queues the events of one change. `next` is the diagram after it, or null when unchanged. */
  const enqueueEvents = useCallback(
    (
      events: CanvasEvent[],
      next: EditorSnapshot | null = null,
      context?: { transactionId: string; cause: CanvasEventCause },
    ) => {
      if (events.length === 0 && !context) return;
      pendingEventsRef.current.push(...events);
      changes.push(
        events,
        next ? validationOf(next, validationInputsRef.current, hostErrorsRef.current) : null,
        next?.edges,
        context,
      );
      setEventFlushTick((tick) => tick + 1);
    },
    [changes],
  );

  /** Publishes a validation change that has no diagram events. */
  const publishValidation = useCallback(
    (cause: CanvasEventCause = 'host') => {
      if (transactionRef.current) {
        transactionRef.current.validationChanged = true;
        return;
      }
      enqueueEvents([], getPresent(), { transactionId: createTransactionId(), cause });
    },
    [enqueueEvents, getPresent],
  );

  const setValidationInputs = useCallback(
    (patch: Partial<ValidationInputs>, onlyIfChanged = false) => {
      changes.init();
      validationInputsRef.current = { ...validationInputsRef.current, ...patch };
      if (onlyIfChanged) {
        const next = validationOf(getPresent(), validationInputsRef.current, hostErrorsRef.current);
        if (sameValidation(changes.current(), next)) return;
      }
      publishValidation();
    },
    [changes, getPresent, publishValidation],
  );

  useEffect(() => {
    if (validationInputsRef.current.knownHostRefs !== knownHostRefs) {
      setValidationInputs({ knownHostRefs, paletteFields }, true);
    }
  }, [knownHostRefs, paletteFields, setValidationInputs]);

  const loadValidationConfig = useCallback(
    (config: unknown): ValidationConfigLoadResult => {
      const result = validateValidationConfig(config);
      if (!result.ok) return { ok: false, errors: result.errors };
      setValidationConfig(result.resolved);
      setValidationInputs({ config: result.resolved });
      return { ok: true };
    },
    [setValidationInputs],
  );

  // Compared by content, so an inline object does not reload the configuration on every render.
  const validationPropKey = typeof validationProp === 'string' ? validationProp : JSON.stringify(validationProp ?? null);
  const appliedValidationKey = useRef<string | null>(initialValidation.ok ? validationPropKey : null);
  const configErrorRef = useRef(onValidationConfigError);
  configErrorRef.current = onValidationConfigError;
  useEffect(() => {
    if (appliedValidationKey.current === validationPropKey) return;
    appliedValidationKey.current = validationPropKey;
    const result = loadValidationConfig(validationProp ?? null);
    if (result.ok) return;
    if (configErrorRef.current) configErrorRef.current(result.errors);
    else console.error('[bpmn-editor] invalid validationConfig', result.errors);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validationPropKey, loadValidationConfig]);

  const setHostErrors = useCallback((next: HostErrors) => {
    if (next === hostErrorsRef.current) return;
    changes.init();
    hostErrorsRef.current = next;
    setHostErrorsState(next);
  }, [changes]);

  const setExecutionStore = useCallback((next: ExecutionStore) => {
    if (next === executionStoreRef.current) return;
    executionStoreRef.current = next;
    setExecutionStoreState(next);
  }, []);

  const applyMode = useCallback((next: CanvasMode) => {
    modeRef.current = next;
    setModeState(next);
    if (next === 'execution') {
      setCommandOpen(false);
      setValidationOpen(false);
      setEventLogOpen(false);
      setEditingFlowId(null);
      setConnectMenu(null);
    }
  }, []);

  useEffect(() => {
    if (isCanvasMode(modeProp)) applyMode(modeProp);
  }, [modeProp, applyMode]);

  /** Pending panel edits are committed first, so the host sees them before the action. */
  const triggerAction = useCallback(
    (menu: EditorMenu, action: ResolvedEditorAction, category?: { id: string; label: string }) => {
      commitRegistry.flushAll();
      enqueueEvents([createEvent('action.triggered', toActionDetail(menu, action, category), 'edit', createTransactionId())]);
    },
    [commitRegistry, enqueueEvents],
  );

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
      changes.init();
      const transaction = transactionRef.current;
      if (transaction) {
        // Follow each step, so a later command in the transaction finds the new ids.
        const hostEvents = diffSnapshots(snapshotOf(getPresent()), snapshotOf(next), 'host', transaction.id);
        if (hostErrorsRef.current !== NO_HOST_ERRORS) {
          setHostErrors(followHostErrors(hostErrorsRef.current, hostEvents));
        }
        setExecutionStore(followExecutionStore(executionStoreRef.current, hostEvents));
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
      setHostErrors(followHostErrors(hostErrorsRef.current, events));
      setExecutionStore(followExecutionStore(executionStoreRef.current, events));
      pushHistory(next, { hostEntries, baseline: options.baseline });
      startAction(cause, transactionId);
      enqueueEvents(events, next);
    },
    [changes, getPresent, pushHistory, amendHistory, replaceHistory, startAction, enqueueEvents, setHostErrors, setExecutionStore],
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
      changes.init();
      const diagramEvents = diffSnapshots(snapshotOf(step.before), snapshotOf(step.after), cause, transactionId);
      setHostErrors(followHostErrors(hostErrorsRef.current, diagramEvents));
      setExecutionStore(followExecutionStore(executionStoreRef.current, diagramEvents));
      replaceHistory(applySelection(step.after, carrySelection(selection, diagramEvents)));
      if (step.hostEntries.length === 0) {
        enqueueEvents(diagramEvents, step.after);
      } else if (cause === 'undo') {
        // The host restores its data before it sees the diagram events.
        const entries = hostUndoStates(step.hostEntries);
        enqueueEvents([createEvent('history.undo', { entries }, cause, transactionId), ...diagramEvents], step.after);
      } else {
        // Elements exist again before the host sets their data.
        const entries = hostRedoStates(step.hostEntries);
        enqueueEvents([...diagramEvents, createEvent('history.redo', { entries }, cause, transactionId)], step.after);
      }
    },
    [changes, startAction, replaceHistory, enqueueEvents, setHostErrors, setExecutionStore],
  );

  const performUndo = useCallback(() => {
    if (modeRef.current === 'execution') return;
    commitRegistry.flushAll();
    if (transactionRef.current) return;
    const selection = selectionOf(getPresent().nodes, getPresent().edges);
    const step = undoHistory();
    if (step) applyHistoryStep(step, selection, 'undo');
  }, [commitRegistry, getPresent, undoHistory, applyHistoryStep]);

  const performRedo = useCallback(() => {
    if (modeRef.current === 'execution') return;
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
      ], next);
    },
    [startAction, enqueueEvents],
  );

  /** Runs a host command against the latest state. Pending panel edits are committed first. */
  const runCommand = useCallback(
    (compute: (state: EditorSnapshot) => CommandOutcome): CommandResult => {
      if (modeRef.current === 'execution') return { ok: false, error: readOnlyError() };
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
      if (modeRef.current === 'execution') return { ok: false, error: readOnlyError() };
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
      if (modeRef.current === 'execution') return;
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
        const events = transaction.pushed
          ? diffSnapshots(snapshotOf(transaction.baseline), snapshotOf(getPresent()), 'host', transaction.id)
          : [];
        if (transaction.pushed) startAction('host', transaction.id);
        enqueueEvents(
          events,
          getPresent(),
          transaction.validationChanged ? { transactionId: transaction.id, cause: 'host' } : undefined,
        );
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
      // Commands right after this one must see the new palette's host refs.
      const elements = flattenPaletteElements(resolvePaletteTree(result.config));
      setValidationInputs({ knownHostRefs: knownHostRefsOf(elements), paletteFields: paletteFieldsOf(elements) }, true);
      return { ok: true };
    },
    [applyPaletteResult, setValidationInputs],
  );

  const replaceDiagram = useCallback(
    (diagram: BpmnDiagram, cause: 'new' | 'import') => {
      setConnectMenu(null);
      setOpenFields(null);
      commitRegistry.flushAll();
      const { nodes: nextNodes, edges: nextEdges } = diagramToFlow(diagram);
      const next: EditorSnapshot = {
        process: diagram.process,
        nodes: applyHostRefAccents(nextNodes, colorByHostRef),
        edges: nextEdges,
      };
      setHostErrors(NO_HOST_ERRORS);
      setExecutionStore(EMPTY_EXECUTION_STORE);
      resetHistory(next);
      publishDiagramReplaced(next, cause);
    },
    [commitRegistry, colorByHostRef, resetHistory, publishDiagramReplaced, setHostErrors, setExecutionStore],
  );

  const newDiagram = useCallback(() => {
    setErrorMessage(null);
    replaceDiagram(createEmptyDiagram(), 'new');
    requestAnimationFrame(() => fitView({ padding: 0.3, duration: 250 }));
  }, [replaceDiagram, fitView]);

  /** Shared by the toolbar and the host. Throws when the XML cannot be imported. */
  const loadDiagramXml = useCallback(
    async (xml: string) => {
      const diagram = await importBpmnXml(xml, extensionNamespaceRef.current);
      replaceDiagram(diagram, 'import');
      setErrorMessage(null);
      requestAnimationFrame(() => fitView({ padding: 0.25, duration: 300 }));
    },
    [replaceDiagram, fitView],
  );

  const importDiagram = useCallback(
    async (xml: string): Promise<CommandResult> => {
      try {
        await loadDiagramXml(xml);
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to import BPMN XML.';
        return { ok: false, error: { code: 'invalid_xml', message } };
      }
    },
    [loadDiagramXml],
  );

  const exportDiagram = useCallback((): Promise<string> => {
    commitRegistry.flushAll();
    const state = getPresent();
    return exportBpmnXml(flowToDiagram(state.process, state.nodes, state.edges), extensionNamespaceRef.current);
  }, [commitRegistry, getPresent]);

  const exportSvg = useCallback(async (): Promise<string> => {
    commitRegistry.flushAll();
    // Pending field commits update React state; wait until the canvas has painted them.
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    const root = rootRef.current;
    const viewport = root?.querySelector<HTMLElement>('.react-flow__viewport');
    if (!root || !viewport) throw new Error('The canvas is not ready.');
    const background = getComputedStyle(root).backgroundColor || '#fafafa';
    // Internal nodes carry the rendered size. History nodes only store the model size,
    // which can be smaller than the label on a start or end event.
    const nodes = getNodes();
    return captureDiagramSvg(viewport, nodes, background, nodes.length ? getNodesBounds(nodes) : null);
  }, [commitRegistry, getPresent]);

  const setElementErrors = useCallback(
    (id: string, errors: string[]): CommandResult => {
      const error = checkHostErrors(id, errors, new Set(getPresent().nodes.map((n) => n.id)));
      if (error) return { ok: false, error };
      const next = withElementErrors(hostErrorsRef.current, id, errors);
      if (next !== hostErrorsRef.current) {
        setHostErrors(next);
        publishValidation();
      }
      return { ok: true };
    },
    [getPresent, setHostErrors, publishValidation],
  );

  const updateHostFields = useCallback(
    (next: HostFields): CommandResult => {
      if (next !== (hostErrorsRef.current.fields ?? NO_HOST_FIELDS)) {
        setHostErrors({ ...hostErrorsRef.current, fields: next });
        if (!sameValidation(changes.current(), validationOf(getPresent(), validationInputsRef.current, hostErrorsRef.current))) {
          publishValidation();
        }
      }
      return { ok: true };
    },
    [changes, getPresent, setHostErrors, publishValidation],
  );

  const setElementFields = useCallback(
    (id: string, fields: ElementFields | null): CommandResult => {
      const error = checkElementFields(id, getPresent().nodes.find((n) => n.id === id), fields);
      if (error) return { ok: false, error };
      return updateHostFields(withElementFields(hostErrorsRef.current.fields ?? NO_HOST_FIELDS, id, fields));
    },
    [getPresent, updateHostFields],
  );

  const setFieldErrors = useCallback(
    (id: string, errors: FieldErrors): CommandResult => {
      const error = checkFieldErrors(id, getPresent().nodes.find((n) => n.id === id), errors);
      if (error) return { ok: false, error };
      return updateHostFields(withFieldErrors(hostErrorsRef.current.fields ?? NO_HOST_FIELDS, id, errors));
    },
    [getPresent, updateHostFields],
  );

  const setFieldLinks = useCallback(
    (id: string, links: FieldLinks): CommandResult => {
      const error = checkFieldLinks(id, getPresent().nodes, links);
      if (error) return { ok: false, error };
      const current = hostErrorsRef.current.links ?? NO_HOST_LINKS;
      const next = withFieldLinks(current, id, links);
      if (next !== current) setHostErrors({ ...hostErrorsRef.current, links: next });
      return { ok: true };
    },
    [getPresent, setHostErrors],
  );

  const setElementActions = useCallback(
    (id: string, actions: ElementAction[] | null): CommandResult => {
      const error = checkElementActionsCommand(id, getPresent().nodes.some((n) => n.id === id), actions);
      if (error) return { ok: false, error };
      const current = hostErrorsRef.current.actions ?? NO_HOST_ACTIONS;
      const next = withElementActions(current, id, actions);
      if (next !== current) setHostErrors({ ...hostErrorsRef.current, actions: next });
      return { ok: true };
    },
    [getPresent, setHostErrors],
  );

  const toggleElementState = useCallback(
    (id: string, stateId: string, shown: boolean): CommandResult => {
      const exists = getPresent().nodes.some((n) => n.id === id);
      const error = checkElementStateCommand(id, exists, stateId, stateCatalogRef.current);
      if (error) return { ok: false, error };
      const current = hostErrorsRef.current.states ?? NO_HOST_STATES;
      const next = withElementState(current, id, stateId, shown);
      if (next !== current) setHostErrors({ ...hostErrorsRef.current, states: next });
      return { ok: true };
    },
    [getPresent, setHostErrors],
  );

  /** Like `triggerAction`. A pending edit may change the element's id, so the new one is reported. */
  const triggerElementAction = useCallback(
    (nodeId: string, action: ResolvedElementAction) => {
      const before = getPresent();
      commitRegistry.flushAll();
      const state = getPresent();
      const id = state === before ? nodeId : currentIdOf(nodeId, diffSnapshots(snapshotOf(before), snapshotOf(state), 'edit', ''));
      const node = state.nodes.find((n) => n.id === id);
      if (!node) return;
      const detail = toElementActionDetail(action, { id, hostRef: node.data.hostRef });
      enqueueEvents([createEvent('action.triggered', detail, 'edit', createTransactionId())]);
    },
    [commitRegistry, getPresent, enqueueEvents],
  );

  const setWorkflowErrors = useCallback(
    (errors: string[]): CommandResult => {
      const error = checkMessages(errors);
      if (error) return { ok: false, error };
      const next = withWorkflowErrors(hostErrorsRef.current, errors);
      if (next !== hostErrorsRef.current) {
        setHostErrors(next);
        publishValidation();
      }
      return { ok: true };
    },
    [setHostErrors, publishValidation],
  );

  const scrollToElement = useCallback(
    (id: string): CommandResult => {
      const center = centerOfNode(getPresent().nodes, id);
      if (!center) {
        return { ok: false, error: { code: 'not_found', message: `No element with id "${id}".` } };
      }
      void setCenter(center.x, center.y, { zoom: getZoom(), duration: 300 });
      return { ok: true };
    },
    [getPresent, setCenter, getZoom],
  );

  const setMode = useCallback(
    (next: CanvasMode): CommandResult => {
      const error = checkCanvasMode(next);
      if (error) return { ok: false, error };
      applyMode(next);
      return { ok: true };
    },
    [applyMode],
  );

  const setWorkflowExecution = useCallback(
    (value: WorkflowExecution | null): CommandResult => {
      const parsed = parseWorkflowExecution(value);
      if (!parsed.ok) return parsed;
      setExecutionStore(withWorkflowExecution(executionStoreRef.current, parsed.value));
      return { ok: true };
    },
    [setExecutionStore],
  );

  const setElementExecution = useCallback(
    (id: string, value: ElementExecution | null): CommandResult => {
      const parsed = checkElementExecution(id, getPresent().nodes.some((n) => n.id === id), value);
      if (!parsed.ok) return parsed;
      setExecutionStore(withElementExecution(executionStoreRef.current, id, parsed.value));
      return { ok: true };
    },
    [getPresent, setExecutionStore],
  );

  const setConnectionOnPath = useCallback(
    (id: string, onPath: boolean): CommandResult => {
      const error = checkConnectionOnPath(id, getPresent().edges.some((e) => e.id === id), onPath);
      if (error) return { ok: false, error };
      setExecutionStore(withConnectionOnPath(executionStoreRef.current, id, onPath));
      return { ok: true };
    },
    [getPresent, setExecutionStore],
  );

  const setExecutionOverlay = useCallback(
    (overlay: ExecutionOverlay | null): CommandResult => {
      const state = getPresent();
      const parsed = parseExecutionOverlay(
        overlay,
        new Set(state.nodes.map((n) => n.id)),
        new Set(state.edges.map((e) => e.id)),
      );
      if (!parsed.ok) return parsed;
      setExecutionStore(storeFromOverlay(parsed.value));
      return { ok: true };
    },
    [getPresent, setExecutionStore],
  );

  useImperativeHandle(
    ref,
    () => ({
      subscribe: (type, handler) => bus.subscribe(type, handler),
      subscribeToChanges: changes.subscribe,
      getValidationState: () => validationOf(getPresent(), validationInputsRef.current, hostErrorsRef.current),
      setWorkflowErrors,
      loadValidationConfig,
      getElement: (id) => {
        const node = getPresent().nodes.find((n) => n.id === id);
        return node ? structuredClone(toElementSnapshot(node, bpmnTypeOf, getPresent().edges)) : null;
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
      setElementErrors,
      setElementFields,
      setFieldErrors,
      setFieldLinks,
      setElementActions,
      addElementState: (id, stateId) => toggleElementState(id, stateId, true),
      removeElementState: (id, stateId) => toggleElementState(id, stateId, false),
      scrollToElement,
      newDiagram,
      importDiagram,
      exportDiagram,
      exportSvg,
      recordChange,
      transaction: runTransaction,
      undo: performUndo,
      redo: performRedo,
      canUndo: canUndoNow,
      canRedo: canRedoNow,
      loadPalette,
      setMode,
      getMode: () => modeRef.current,
      setWorkflowExecution,
      setElementExecution,
      setConnectionOnPath,
      setExecutionOverlay,
      getExecutionOverlay: () => overlayFromStore(executionStoreRef.current),
    }),
    [
      loadPalette,
      setMode,
      setWorkflowExecution,
      setElementExecution,
      setConnectionOnPath,
      setExecutionOverlay,
      changes,
      setWorkflowErrors,
      loadValidationConfig,
      setElementErrors,
      setElementFields,
      setFieldErrors,
      setFieldLinks,
      setElementActions,
      toggleElementState,
      scrollToElement,
      newDiagram,
      importDiagram,
      exportDiagram,
      exportSvg,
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

  /** A field click that waits for the selection it caused. */
  const pendingFieldClick = useRef<ElementFieldClickedDetail | null>(null);

  // selection.changed: once per render in which the selected set differs (R4.2, R4.3).
  useEffect(() => {
    const previous = lastSelectionRef.current;
    if (sameSelection(previous, selection)) return;
    lastSelectionRef.current = selection;
    const { cause, transactionId } = currentActionContext();
    const events = [createEvent('selection.changed', { ...selection, previous }, cause, transactionId)];
    const clicked = pendingFieldClick.current;
    pendingFieldClick.current = null;
    if (clicked && selection.elementIds.includes(clicked.elementId)) {
      events.push(createEvent('element.fieldClicked', clicked, 'edit', transactionId));
    }
    enqueueEvents(events);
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
    if (batch.length === 0 && !changes.hasPending()) return;
    pendingEventsRef.current = [];
    // Taken before handlers run, so a change they make waits for the next delivery.
    const deliverChanges = changes.take();
    for (const event of batch) {
      bus.publish(event);
    }
    deliverChanges();
  }, [eventFlushTick, bus, changes]);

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

  // React Flow listens for Delete on the whole document, so deletion is handled here,
  // limited to this editor. It still goes through React Flow to remove edges and children.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      if (modeRef.current === 'execution') return;
      if (!isEventForEditor(event, rootRef.current)) return;
      const target = event.target as Node;
      if (isTextEntryTarget(target)) return;
      if (target instanceof Element && target.closest('.nokey')) return;
      if (!(target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement)) {
        event.preventDefault();
      }
      const { nodes: flowNodes, edges: flowEdges } = flowStore.getState();
      void deleteElements({
        nodes: flowNodes.filter((n) => n.selected),
        edges: flowEdges.filter((e) => e.selected),
      });
      flowStore.setState({ nodesSelectionActive: false });
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [deleteElements, flowStore]);

  // Keyboard shortcuts: Cmd/Ctrl+K, Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z. Only while focus is in the editor.
  useEffect(() => {
    if (!keyboardShortcuts) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as Node | null;
      if (!target || !rootRef.current?.contains(target)) return;

      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (modeRef.current !== 'execution') setCommandOpen((v) => !v);
        return;
      }

      if (isTextEntryTarget(target)) return;

      if (!mod) return;
      if (modeRef.current === 'execution') return;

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
    () => violationsOf({ process, nodes, edges }, { knownHostRefs, paletteFields, config: validationConfig }, hostErrors),
    [process, nodes, edges, knownHostRefs, paletteFields, validationConfig, hostErrors],
  );
  const workflowViolations = useMemo(() => {
    const ids = new Set(nodes.map((n) => n.id));
    return violations.filter((v) => v.elementId === undefined || !ids.has(v.elementId));
  }, [violations, nodes]);
  const flowCounts = useMemo(() => countFlows(edges), [edges]);

  // Show violation messages on the nodes they belong to. Kept out of history on purpose.
  const renderedNodes = useMemo(() => {
    const errorsByNode = new Map<string, ValidationViolation[]>();
    for (const v of violations) {
      if (v.elementId === undefined) continue;
      const list = errorsByNode.get(v.elementId) ?? [];
      list.push(v);
      errorsByNode.set(v.elementId, list);
    }
    return nodes.map((node) => {
      const errors = execution ? undefined : errorsByNode.get(node.id);
      const moded = hasGatewayMode(node.type);
      const fields = execution ? undefined : fieldsOf(node, paletteFields, hostErrors.fields ?? NO_HOST_FIELDS);
      if (!errors && !moded && !fields) return node;
      return {
        ...node,
        data: {
          ...node.data,
          ...(fields ? { fields } : {}),
          ...(errors ? { errors } : {}),
          ...(moded ? { gatewayMode: gatewayModeOf(node, flowCounts) } : {}),
        },
      };
    });
  }, [nodes, violations, flowCounts, paletteFields, hostErrors, execution]);

  const setSelection = useCallback(
    (next: SelectionIds) => replaceHistory(applySelection(getPresent(), next)),
    [getPresent, replaceHistory],
  );

  const hostLinks = hostErrors.links ?? NO_HOST_LINKS;
  const selectedField = useMemo<SelectedField | null>(() => {
    if (!openFields || fieldSelection?.open !== openFields) return null;
    const { field } = fieldSelection;
    return { field, linked: linkedFields(hostLinks, renderedNodes, openFields.nodeId, field) };
  }, [openFields, fieldSelection, hostLinks, renderedNodes]);

  const fieldsActions = useMemo<FieldsActions>(
    () => ({
      open: openFields,
      selected: selectedField,
      glowing: new Set(selectedField?.linked.map((l) => l.elementId)),
      show: setOpenFields,
      click: (nodeId, field) => {
        commitRegistry.flushAll();
        const state = getPresent();
        const node = state.nodes.find((n) => n.id === nodeId);
        if (!node) return;
        if (openFields?.nodeId === nodeId) setFieldSelection({ open: openFields, field });
        const detail: ElementFieldClickedDetail = { elementId: nodeId, hostRef: node.data.hostRef ?? null, ...field };
        const next: SelectionIds = { elementIds: [nodeId], connectionIds: [] };
        if (sameSelection(lastSelectionRef.current, next)) {
          setSelection(next);
          enqueueEvents([createEvent('element.fieldClicked', detail, 'edit', createTransactionId())]);
          return;
        }
        pendingFieldClick.current = detail;
        startAction('edit');
        setSelection(next);
      },
    }),
    [openFields, selectedField, commitRegistry, getPresent, setSelection, enqueueEvents, startAction],
  );

  const hostActions = hostErrors.actions ?? NO_HOST_ACTIONS;
  const elementActionsMenu = useMemo<ElementActionsMenu>(() => {
    const byNode = new Map<string, readonly ResolvedElementAction[]>();
    if (paletteActions.size > 0 || hostActions.active.size > 0) {
      for (const node of nodes) {
        const list = actionsOf(node, paletteActions, hostActions);
        if (list.length > 0) byNode.set(node.id, list);
      }
    }
    return { byNode, library: customIcons, trigger: triggerElementAction };
  }, [nodes, paletteActions, hostActions, customIcons, triggerElementAction]);

  const hostStates = hostErrors.states ?? NO_HOST_STATES;
  const elementStatesView = useMemo<ElementStatesView>(() => {
    const byNode = new Map<string, readonly ElementState[]>();
    for (const id of hostStates.active.keys()) byNode.set(id, statesOf(id, stateCatalog, hostStates));
    return { byNode, library: customIcons };
  }, [stateCatalog, hostStates, customIcons]);

  const executionView = useMemo<ExecutionView>(() => {
    const overlay = overlayFromStore(executionStore);
    return { execution, overlay, path: new Set(overlay.path) };
  }, [execution, executionStore]);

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

  // Tell each flow whether it can be a default flow. Kept out of history on purpose.
  const renderedEdges = useMemo(() => {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    return edges.map((edge) => {
      const source = byId.get(edge.source) ?? null;
      if (!canBeDefaultFlow(source?.type, gatewayModeOf(source, flowCounts), edge.data?.isDefault)) return edge;
      return {
        ...edge,
        data: {
          name: edge.data?.name ?? '',
          ...edge.data,
          canBeDefault: true,
          sourceSelected: Boolean(source?.selected),
        },
      };
    });
  }, [edges, nodes, flowCounts]);

  const onNodesChange = useCallback(
    (changes: NodeChange<FlowBpmnNode>[]) => {
      if (modeRef.current === 'execution') {
        // Dimension updates are view measurements, not edits. The minimap skips nodes
        // that have no measured size, so those updates still have to land.
        changes = changes.filter((change) => change.type === 'select' || change.type === 'dimensions');
        if (changes.length === 0) return;
      }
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
      if (resized.size > 0 && modeRef.current !== 'execution') {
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
      if (modeRef.current === 'execution') {
        changes = changes.filter((change) => change.type === 'select');
        if (changes.length === 0) return;
      }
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
      if (modeRef.current === 'execution') return;
      if (!connection.source || !connection.target) return;
      if (!isValidConnection(connection)) return;

      const state = getPresent();
      const id = generateElementId('Flow_', existingIds);
      const newEdge = createFlowEdge(id, connection.source, connection.target, connection.sourceHandle, connection.targetHandle);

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
      options: { name?: string; accentColor?: string; hostRef?: string; gatewayMode?: GatewayMode } = {},
      from?: ConnectSource,
    ) => {
      const { name, accentColor, hostRef, gatewayMode } = options;
      const state = getPresent();
      let snappedPosition = snapToGrid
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
      let containingFrameId = findContainingFrame(snappedPosition, frames);
      let baseNodes = state.nodes;
      let sourceHandle: string | null = null;

      // A connected element goes beside its source and into the same container.
      if (from) {
        const source = byId.get(from.nodeId);
        if (!source || !canFollow(nodeType, Boolean(source.parentId))) return;
        const lookup = flowStore.getState().nodeLookup;
        const boxOf = (node: FlowBpmnNode): Box => {
          const measured = lookup.get(node.id)?.measured ?? node.measured;
          const size =
            node.type === 'subProcess'
              ? node.data.size
              : measured?.width && measured.height
                ? { width: measured.width, height: measured.height }
                : renderedSize(node.type);
          return { ...node.position, ...size };
        };
        const frame = source.parentId ? byId.get(source.parentId) : undefined;
        const placement = placeConnectedElement({
          source: boxOf(source),
          size: renderedSize(nodeType),
          side: from.side,
          obstacles: state.nodes
            .filter((n) => n.id !== source.id && (n.parentId ?? null) === (source.parentId ?? null))
            .map(boxOf),
          frame: frame?.data.size,
          snap: snapToGrid,
        });
        sourceHandle = placement.side === from.side ? from.handleId : 'right';
        containingFrameId = frame?.id;
        const origin = frame ? absolutePositionOf(frame, byId) : { x: 0, y: 0 };
        snappedPosition = { x: origin.x + placement.position.x, y: origin.y + placement.position.y };
        const grown = placement.frameSize;
        if (frame && grown && (grown.width !== frame.data.size.width || grown.height !== frame.data.size.height)) {
          baseNodes = state.nodes.map((n) =>
            n.id === frame.id
              ? { ...n, width: grown.width, height: grown.height, measured: { ...grown }, data: { ...n.data, size: grown } }
              : n,
          );
        }
      }

      // The element and its flow are one undo step.
      const commitAdded = (added: FlowBpmnNode[], selectedId: string) => {
        let nextEdges = state.edges;
        if (from) {
          const ids = new Set([...existingIds, ...added.map((n) => n.id)]);
          nextEdges = [...state.edges, createFlowEdge(generateElementId('Flow_', ids), from.nodeId, selectedId, sourceHandle, 'left')];
        }
        commit(
          applySelection(
            { process: state.process, nodes: [...baseNodes, ...added], edges: nextEdges },
            { elementIds: [selectedId], connectionIds: [] },
          ),
        );
      };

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
        commitAdded(flowNodes, frameNode.id);
        return;
      }

      const modelNode = createNode(nodeType, snappedPosition, existingIds, {
        name: name ?? '',
        ...newNodeProperties(nodeType, gatewayMode),
        ...(containingFrameId ? { parentId: containingFrameId } : {}),
      });
      const parentPosition = containingFrameId
        ? frames.find((f) => f.id === containingFrameId)?.position
        : undefined;
      const flowNode = withPaletteData(toFlowNode(modelNode, parentPosition));
      commitAdded([flowNode], flowNode.id);
    },
    [snapToGrid, existingIds, getPresent, showToast, commit, flowStore],
  );

  const connectHandleActions = useMemo<ConnectHandleActions>(
    () => ({
      active: connectMenu?.source ?? null,
      toggle: (source, anchor) =>
        setConnectMenu((current) =>
          current?.source.nodeId === source.nodeId && current.source.handleId === source.handleId
            ? null
            : { source, anchor },
        ),
    }),
    [connectMenu],
  );
  const closeConnectMenu = useCallback(() => setConnectMenu(null), []);
  const connectSource = connectMenu ? nodes.find((n) => n.id === connectMenu.source.nodeId) : undefined;
  const connectInsideFrame = Boolean(connectSource?.parentId);
  const connectSourceType = connectSource?.type;
  const connectableCategories = useMemo(
    () => connectableTree(paletteTree, connectInsideFrame, offeredAfter(connectSourceType, validationConfig)),
    [paletteTree, connectInsideFrame, connectSourceType, validationConfig],
  );
  useEffect(() => {
    if (connectMenu && !connectSource) setConnectMenu(null);
  }, [connectMenu, connectSource]);

  const addConnectedElement = (element: ResolvedPaletteElement) => {
    if (!connectMenu) return;
    setConnectMenu(null);
    commitRegistry.flushAll();
    addNodeAtPosition(
      element.nodeType,
      { x: 0, y: 0 },
      { name: element.defaultName, accentColor: element.color, hostRef: element.hostRef, gatewayMode: element.gatewayMode },
      connectMenu.source,
    );
  };

  const handleQuickAddNode = useCallback(
    (element: ResolvedPaletteElement) => {
      const bounds = (canvasRef.current ?? rootRef.current)?.getBoundingClientRect();
      if (!bounds) return;
      const center = screenToFlowPosition({
        x: bounds.left + bounds.width / 2,
        y: bounds.top + bounds.height / 2,
      });
      addNodeAtPosition(
        element.nodeType,
        {
          x: center.x - 100 + (nodes.length % 4) * 24,
          y: center.y - 30 + (nodes.length % 4) * 24,
        },
        { name: element.defaultName, accentColor: element.color, hostRef: element.hostRef, gatewayMode: element.gatewayMode },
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
    ({ name, type, icon, hostRef, actions }: AddElementPayload) => {
      const folderId = addTargetFolderId;
      const converter = getConverterByNodeType(type);
      if (!folderId || !converter) return;
      setPalette((prev) =>
        addElementToFolder(prev, folderId, {
          id: createUniquePaletteId(`element-${Date.now().toString(36)}`, collectPaletteIds(prev)),
          label: name,
          bpmnType: converter.bpmnType,
          ...(converter.eventDefinition ? { eventDefinition: converter.eventDefinition } : {}),
          ...(converter.taskDefinition ? { taskDefinition: converter.taskDefinition } : {}),
          icon,
          defaultName: name,
          ...(hostRef ? { hostRef } : {}),
          ...(actions?.length ? { actions } : {}),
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
      if (modeRef.current === 'execution') return;
      const nodeType = event.dataTransfer.getData('application/bpmn-node-type') as BpmnNodeType;
      if (!nodeType) return;

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      const gatewayMode = event.dataTransfer.getData('application/bpmn-gateway-mode');
      addNodeAtPosition(nodeType, position, {
        gatewayMode: isGatewayMode(gatewayMode) ? gatewayMode : undefined,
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
      if (modeRef.current === 'execution') return;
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

  const handleGatewayMode = useCallback(
    (nodeId: string, gatewayMode: GatewayMode) => handleUpdateNode(nodeId, { properties: { gatewayMode } }),
    [handleUpdateNode],
  );

  const handleUpdateEdge = useCallback(
    (edgeId: string, patch: ConnectionPatch) =>
      applyPanelEdit((state) => updateConnection(state, edgeId, patch)),
    [applyPanelEdit],
  );

  const [editingFlowId, setEditingFlowId] = useState<string | null>(null);
  const flowActions = useMemo<FlowActions>(
    () => ({
      setDefault: (edgeId, isDefault) => {
        commitRegistry.flushAll();
        handleUpdateEdge(edgeId, { isDefault });
      },
      select: (edgeId) => setSelection({ elementIds: [], connectionIds: [edgeId] }),
      editingId: editingFlowId,
      startEdit: (edgeId) => {
        if (modeRef.current === 'execution') return;
        commitRegistry.flushAll();
        setSelection({ elementIds: [], connectionIds: [edgeId] });
        setEditingFlowId(edgeId);
      },
      commitEdit: (edgeId, name) => {
        setEditingFlowId(null);
        const edge = getPresent().edges.find((e) => e.id === edgeId);
        // Compared as shown, so a label from an import with spaces around it can still be kept.
        if (edge && name !== (edge.data?.name ?? '').trim()) handleUpdateEdge(edgeId, { name });
      },
      cancelEdit: () => setEditingFlowId(null),
    }),
    [editingFlowId, commitRegistry, getPresent, handleUpdateEdge, setSelection],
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

  const handleImportXml = useCallback(
    async (xml: string) => {
      try {
        setErrorMessage(null);
        await loadDiagramXml(xml);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to import BPMN XML.');
      }
    },
    [loadDiagramXml],
  );

  const handleExportXml = useCallback(async () => {
    try {
      setErrorMessage(null);
      const pending = exportDiagram();
      const state = getPresent();
      const xml = await pending;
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
  }, [exportDiagram, getPresent, violations, showToast]);

  return (
    <CommitRegistryContext.Provider value={commitRegistry}>
    <GatewayModeContext.Provider value={handleGatewayMode}>
    <FlowActionsContext.Provider value={flowActions}>
    <ConnectHandleContext.Provider value={connectHandleActions}>
    <FieldsContext.Provider value={fieldsActions}>
    <ElementActionsContext.Provider value={elementActionsMenu}>
    <ElementStatesContext.Provider value={elementStatesView}>
    <ExecutionContext.Provider value={executionView}>
    <div
      ref={rootRef}
      className={`${EDITOR_ROOT_CLASS}${darkMode ? ' dark' : ''}${execution ? ' execution-mode' : ''}`}
    >
      {!execution && ui.toolbar.visible && (
        <Toolbar
          processName={process.name}
          darkMode={darkMode}
          onRenameProcess={(name) => handleUpdateProcess({ name })}
          onNew={newDiagram}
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
          showAddNode={ui.toolbar.addNode}
          showImport={ui.toolbar.importDiagram}
          showExport={ui.toolbar.exportDiagram}
          showValidate={ui.toolbar.validate}
          showEventLog={ui.toolbar.eventLog}
          showTheme={ui.toolbar.theme}
          actions={actions.toolbar}
          library={customIcons}
          onAction={(action) => triggerAction('toolbar', action)}
        />
      )}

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
        {!execution && (
        <Palette
          categories={paletteTree}
          library={customIcons}
          onAddNode={handleQuickAddNode}
          onOpenAddElement={openAddElement}
          onOpenAddCategory={() => setAddCategoryOpen(true)}
          onRemoveElement={handleRemovePaletteElement}
          onImportPalette={() => paletteFileInput.current?.click()}
          onExportPalette={handleExportPalette}
          showAddElement={ui.palette.addElement}
          showImportPalette={ui.palette.importPalette}
          showExportPalette={ui.palette.exportPalette}
          showAddCategory={ui.palette.addCategory}
          actions={actions.palette}
          categoryActions={actions.category}
          onAction={(action, folder) => triggerAction(folder ? 'category' : 'palette', action, folder)}
          paletteDirty={paletteDirty}
          errors={paletteErrors}
          onDismissErrors={() => setPaletteErrors([])}
        />
        )}

        <main ref={canvasRef} className="relative min-w-0 flex-1" onDrop={onDrop} onDragOver={onDragOver}>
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
            onEdgeDoubleClick={(_, edge) => { if (!execution) flowActions.startEdit?.(edge.id); }}
            onConnectStart={closeConnectMenu}
            connectOnClick={false}
            connectionDragThreshold={CONNECT_DRAG_THRESHOLD}
            onConnectEnd={onConnectEnd}
            isValidConnection={isValidConnection}
            nodesDraggable={!execution}
            nodesConnectable={!execution}
            edgesReconnectable={false}
            snapToGrid={execution ? false : snapToGrid}
            snapGrid={[20, 20]}
            deleteKeyCode={null}
            panActivationKeyCode={editorActive ? 'Space' : null}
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
                execution={execution}
              />
            </Panel>

            {execution && (
              <Panel position="top-left" className="!m-4">
                <WorkflowExecutionBadge workflow={executionView.overlay.workflow} />
              </Panel>
            )}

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

          {!execution && <EventLogPanel
            open={ui.toolbar.eventLog && eventLogOpen}
            entries={eventLog}
            settings={eventLogSettings}
            onClose={() => setEventLogOpen(false)}
            onClear={() => setEventLog([])}
            onSettingsChange={setEventLogSettings}
          />}

          {!execution && !ui.toolbar.validate && !validationOpen && (
            <WorkflowErrorsIndicator violations={workflowViolations} onOpen={() => setValidationOpen(true)} />
          )}
          {!execution && <ValidationPanel
            open={validationOpen}
            violations={violations}
            onClose={() => setValidationOpen(false)}
            onSelect={handleSelectViolation}
          />}
        </main>

        {!execution && formMode === 'schema' && (
          <PropertiesPanel
            process={process}
            selectedNode={selectedNode}
            selectedEdge={selectedEdge}
            gatewayMode={gatewayModeOf(selectedNode ?? sourceNodeForEdge, flowCounts)}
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

      {!execution && connectMenu && connectSource && (
        <AddConnectedElementMenu
          key={`${connectMenu.source.nodeId}:${connectMenu.source.handleId}`}
          anchor={connectMenu.anchor}
          categories={connectableCategories}
          library={customIcons}
          onSelect={addConnectedElement}
          onClose={closeConnectMenu}
        />
      )}

      <Toast toast={toast} onDismiss={dismissToast} />

      <CommandPalette
        open={!execution && commandOpen}
        darkMode={darkMode}
        elements={paletteElements}
        library={customIcons}
        onClose={() => setCommandOpen(false)}
        onAddNode={handleQuickAddNode}
        onOpenCreateAction={() => openAddElement(defaultAddFolderId)}
        onFitView={() => fitView({ padding: 0.25, duration: 300 })}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        showAddNode={ui.toolbar.addNode}
        showAddElement={ui.palette.addElement}
        showTheme={ui.toolbar.theme}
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
    </ExecutionContext.Provider>
    </ElementStatesContext.Provider>
    </ElementActionsContext.Provider>
    </FieldsContext.Provider>
    </ConnectHandleContext.Provider>
    </FlowActionsContext.Provider>
    </GatewayModeContext.Provider>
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
  /**
   * Which palette and toolbar controls the user can see. Omitted flags stay visible.
   * Hiding a control does not disable the matching handle command.
   */
  ui?: EditorUiConfig;
  /**
   * Host actions for the palette menu, every category menu and the toolbar. Clicking one
   * publishes an `action.triggered` event.
   */
  actions?: EditorActions;
  /** States the host can show as badges on elements with `addElementState`. */
  elementStates?: ElementState[];
  /**
   * XML namespace and prefix of the `hostRef` and `taskType` attributes in BPMN files. Defaults
   * to `bpe` and `https://bpmn-editor.dev/schema/1.0`. Import reads both this and the default
   * namespace. With an invalid value, import and export fail.
   */
  extensionNamespace?: ExtensionNamespace;
  /**
   * Validation rules as an object or a JSON string. Omitted rules keep their defaults.
   * A later change replaces what `loadValidationConfig` loaded.
   */
  validationConfig?: ValidationConfig | string;
  /** Called when the `validationConfig` prop is rejected. Defaults to logging the errors. */
  onValidationConfigError?: (errors: ValidationConfigError[]) => void;
  /**
   * `editor`: the current canvas. `execution`: view-only progress canvas. Default `editor`.
   * A later change, or `setMode` on the handle, switches the running instance.
   */
  mode?: CanvasMode;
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
