# BPMN Editor

A modern, browser-only workflow builder built with **React Flow**, **bpmn-moddle**, **Tailwind CSS**, and **TypeScript** that imports and exports standard **BPMN 2.0 XML**. Engine-specific extension attributes can be layered on downstream via a dedicated adapter.

## Features (Phase 1 MVP)

- **Elements**: Start Event, End Event, Service Task, User Task, Exclusive Gateway, Parallel Gateway, Multi Router (inclusive gateway), Timer, Schedule and Message events, Nested Workflow (call activity), Inline Sub-Process (frame), and Sequence Flows.
- **Palette**: Configured by a JSON document (folders and elements, color inheritance, custom SVG icons up to 20 KB). Import and export it from the palette panel, and add elements or categories there.
- **Validation**: The Validate action lists rule violations (V1 to V5, V7, V9, V10, see `fsd/epic_1_requirements.md`; V11 and V12 for host refs, see `fsd/epic-data-flow.md`). Connections that break V1 to V4, or that cross a sub-process boundary, are rejected when they are drawn.
- **Canvas**: Drag-and-drop palette with search, `Cmd+K` command palette, inline `+` edge insertion, move, connect, delete, snap-to-grid, minimap, zoom/fit, and undo/redo (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`).
- **Connection rules**: Smooth-step edges; prevents incoming flows to Start Events, outgoing flows from End Events, self-loops, and flows that cross an inline sub-process boundary.
- **Properties panel**:
  - Process: `id`, `name`, `isExecutable`.
  - All elements: `id` (with inline validation), `name`.
  - Timer: ISO 8601 `duration` with a readable preview. Schedule: `date-time` picker that stores an ISO 8601 value with its time-zone offset. Message: required `message name`, shared by events with the same name.
  - Nested Workflow: required `called process ID`.
  - Sequence Flow: `conditionExpression` and `default` flow toggle on Exclusive Gateways and Multi Routers.
- **Import / Export**: Imports and exports standard BPMN 2.0 XML including BPMNDI shapes and waypoints, with lossless round-tripping.
- **Themes**: Light and dark mode driven by CSS variable design tokens (see `DESIGN.md`).

## Getting Started

```bash
npm install
npm run dev
```

Run tests:

```bash
npm test
```

Build for production:

```bash
npm run build
```

## Architecture

The codebase is split into three decoupled layers so that BPMN XML parsing/serialization has no React dependency and new element types can be added cleanly:

```text
src/
├── model/          # Pure internal graph model (no React, no bpmn-moddle)
│   ├── types.ts        # BpmnDiagram, BpmnNode, BpmnEdge, ProcessMeta
│   ├── registry.ts     # NODE_TYPE_REGISTRY (metadata, sizes, ID prefixes, connection flags)
│   ├── validation.ts   # Connection rules (validateConnection) and diagram rules (validateDiagram)
│   ├── subProcess.ts   # Inline sub-process helpers (default frame, frame hit testing)
│   └── timeValues.ts   # ISO 8601 durations and date-time conversions
│
├── bpmn/           # Standard BPMN 2.0 XML <-> internal model conversion (no React)
│   ├── moddle.ts       # BpmnModdle instance
│   ├── converters.ts   # NODE_CONVERTERS registry (BPMN $type <-> BpmnNodeType, event definitions, root bpmn:message)
│   ├── importBpmn.ts   # XML -> BpmnDiagram (including BPMNDI)
│   ├── exportBpmn.ts   # BpmnDiagram -> XML (including BPMNDI)
│   ├── extensions.ts   # bpe:hostRef attribute and its namespace
│   ├── __fixtures__/   # Standard BPMN 2.0 XML samples
│   └── __tests__/      # Round-trip and validation tests
│
├── editor/         # React Flow UI
│   ├── BpmnEditor.tsx      # Main canvas, drag/drop, undo/redo, import/export
│   ├── modelAdapter.ts     # BpmnDiagram <-> React Flow nodes/edges (frame-relative child positions)
│   ├── Palette.tsx         # Collapsible left node palette with search and JSON import/export
│   ├── CommandPalette.tsx  # Cmd+K quick-add modal
│   ├── PropertiesPanel.tsx # Animated right-side properties sheet
│   ├── Toolbar.tsx         # Inline process title, New, Import/Export XML, Validate, Theme
│   ├── CanvasControls.tsx  # Floating bottom-left zoom/fit/grid/undo/redo controls
│   ├── commands.ts         # Pure diagram edits shared by the panel and host commands (error codes)
│   ├── historyModel.ts     # Pure undo timeline: diagram states plus recorded host changes
│   ├── useHistory.ts       # React wrapper around the history model (synchronous reads)
│   ├── commitRegistry.ts   # Debounced panel edits; flushed before undo, redo, commands, export
│   ├── nodes/              # Workflow node components, including the sub-process frame
│   ├── icons/              # Icon library: Lucide names, custom SVG masks, icon picker
│   └── edges/              # Smooth-step SequenceFlowEdge with inline "+" insertion
│
├── events/         # Canvas event catalog, bus, snapshots and the change diff (no React)
│
├── palette/        # Palette JSON engine: schema, validation, colors, icons, import/export (no React)
│   ├── defaultPalette.json  # Built-in palette
│   └── __tests__/
│
└── components/ui/  # shadcn/ui-style primitives
```

## Host Application Configuration

The editor is meant to be embedded inside another application (the host). The editor owns the BPMN flow: which elements exist, how they connect, and the standard BPMN properties that control the flow. The host owns what each element *does*: its business data, forms, and backend calls. The editor never calls the host's backend. The host listens to events and calls commands on the editor handle.

Full requirements: `fsd/epic-data-flow.md` (identity, events, commands, undo) and `fsd/epic-events-requirements.md` (event delivery).

### Embed the editor

```tsx
import { useEffect, useRef } from 'react';
import { BpmnEditor, type BpmnEditorHandle } from './editor';
import type { PaletteConfig } from './palette';

export function HostApp({ palette }: { palette: PaletteConfig }) {
  const editorRef = useRef<BpmnEditorHandle>(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const unsubscribe = editor.subscribe('*', (event) => {
      console.log(event.type, event.cause, event.detail);
    });
    return unsubscribe;
  }, []);

  return (
    <BpmnEditor
      ref={editorRef}
      paletteConfig={palette}
      formMode="schema"
      keyboardShortcuts
    />
  );
}
```

| Prop | Default | Purpose |
| --- | --- | --- |
| `paletteConfig` | editor's saved palette | The palette document. See below. |
| `formMode` | `'schema'` | `'schema'`: the editor shows its properties panel. `'host'`: the panel is hidden and the host edits element data through commands. |
| `keyboardShortcuts` | `true` | `false` registers no keyboard shortcuts, so the host can bind its own keys. |

When shortcuts are on, `Cmd/Ctrl+K`, `Cmd/Ctrl+Z` and `Cmd/Ctrl+Shift+Z` (or `Ctrl+Y`) only act while focus is inside the editor. In text fields, `Cmd/Ctrl+Z` stays with the browser's own text undo.

### Initialize the palette

The host declares the elements users can place. Each element leaf says what the element is in BPMN (`bpmnType`) and, optionally, what it is for the host (`hostRef`).

```ts
const palette: PaletteConfig = {
  version: 1,
  categories: [
    {
      id: 'events',
      label: 'Events',
      children: [
        { id: 'start', label: 'Start', bpmnType: 'bpmn:StartEvent', icon: 'Play' },
        { id: 'end', label: 'End', bpmnType: 'bpmn:EndEvent', icon: 'Square' },
      ],
    },
    {
      id: 'billing',
      label: 'Billing',
      color: '#0ea5e9',
      children: [
        {
          id: 'charge-card',
          label: 'Charge card',
          bpmnType: 'bpmn:ServiceTask',
          hostRef: 'billing.chargeCard',
          icon: 'CreditCard',
          defaultName: 'Charge card',
        },
        {
          id: 'approve-refund',
          label: 'Approve refund',
          bpmnType: 'bpmn:UserTask',
          hostRef: 'billing.approveRefund',
          icon: 'UserCheck',
        },
      ],
    },
  ],
};
```

| Field | Purpose |
| --- | --- |
| `version` | Must be `1`. Unknown versions are rejected. |
| `categories` | Root folders. Each folder has `id`, `label`, optional `icon` and `color`, and `children` (folders or elements). |
| `id` | Palette identifier of the entry. Unique in the document. |
| `bpmnType` | The BPMN element, for example `bpmn:ServiceTask`. Add `eventDefinition` (`timer`, `schedule`, `message`) for kinds that share `bpmn:IntermediateCatchEvent`. |
| `hostRef` | Optional. The host's identifier for what this element represents. Copied onto every element placed from this entry. |
| `icon` | A Lucide name (for example `"Play"`) or `custom:<iconId>`. |
| `color`, `defaultName` | Optional. Folder `color` applies to descendants unless an element sets its own. |
| `customIcons` | Optional SVGs embedded in an exported palette, so the file stays portable. |

Rules for `hostRef`:

- It must be a non-empty string and unique across the palette. A palette that breaks this is rejected, and the editor keeps the last valid palette and shows the errors.
- Elements without a `hostRef` are plain BPMN elements (start, end, gateways). Their `hostRef` in events is `null`.
- The type of an element with a `hostRef` is locked: the panel hides the type selector, and `updateElement(id, { type })` fails with `type_locked`.
- `hostRef` is saved in the BPMN XML as `bpe:hostRef` (namespace `https://bpmn-editor.dev/schema/1.0`), so a round trip keeps it. Other BPMN tools ignore the attribute.
- On import, a `hostRef` that is not in the current palette is kept and reported by validation (V11). An element whose BPMN type differs from its palette entry is reported as V12.

Other palette rules: when `paletteConfig` is set, that document is the palette and the editor does not write it to `localStorage`. When the prop is omitted, the editor uses its own saved palette (or the built-in default). Users can still import and export palette JSON from the palette panel. Schema and helpers live in `src/palette/` (`PaletteConfig`, `validatePaletteConfig`, `parsePaletteJson`, `createDefaultPalette`).

#### Load a palette at runtime

The prop does not tell the host when a document is rejected; the errors only appear in the palette panel. To get the result back, call `loadPalette` on the handle with a palette object or a JSON string:

```ts
const result = editorRef.current?.loadPalette(paletteFromServer);
if (result && !result.ok) {
  for (const error of result.errors) console.warn(`${error.path}: ${error.message}`);
}
```

- It runs the same validation as the prop and the palette file import, including the `hostRef` rules.
- On success it replaces the palette and adds any embedded custom icons to the icon library. When `paletteConfig` is not set, the loaded palette is saved like a user import.
- On failure it keeps the current palette, shows the errors in the palette panel, and returns them as `{ ok: false, errors: [{ path, message }] }`.
- When `paletteConfig` is set, a later change to the prop replaces what `loadPalette` loaded. Use one or the other.
- Loading a palette does not change the diagram. Elements placed earlier keep their `hostRef`; validation reports any that the new palette does not know (V11).

### Element identity and host data

Three values identify an element:

| Value | Meaning | Changes? |
| --- | --- | --- |
| `id` | The BPMN element id, unique in the diagram. | Yes. The user or the host can rename it; `element.idChanged` reports it. |
| `hostRef` | What the element is for the host (from the palette). | No. |
| `bpmnType` | The BPMN element, for example `bpmn:ServiceTask`. | Only for tasks without a `hostRef`. |

The host keeps its own data per element, keyed by element `id`:

```ts
const hostData = new Map<string, ChargeCardSettings>();

editor.subscribe('element.added', ({ detail }) => {
  if (detail.element.hostRef === 'billing.chargeCard') {
    hostData.set(detail.element.id, { currency: 'EUR', retries: 3 });
  }
});
editor.subscribe('element.idChanged', ({ detail }) => {
  const data = hostData.get(detail.oldId);
  if (data) {
    hostData.delete(detail.oldId);
    hostData.set(detail.newId, data);
  }
});
editor.subscribe('element.removed', ({ detail }) => {
  hostData.delete(detail.element.id);
});
editor.subscribe('diagram.replaced', ({ detail }) => {
  // New diagram or import: start from scratch, then add data for detail.elements.
  hostData.clear();
});
```

An undo that brings back a removed element publishes `element.added` again. To restore the host's data for it, record the host data in the editor's history (see "Undo and redo" below) or keep removed entries around until the history no longer needs them.

### Events

`subscribe(type, handler)` registers for one type, or for all with `'*'`. It returns an unsubscribe function. Events are delivered after the canvas change has rendered. A handler's return value is ignored, and a throwing handler does not roll back the diagram. The in-editor event log filter does not affect host handlers.

Every event has `id`, `type`, `timestamp`, `cause`, `transactionId` and a typed `detail`. All events from one action share one `transactionId`.

| Type | When | `detail` |
| --- | --- | --- |
| `element.added` | An element is placed (or comes back on undo) | `element` |
| `element.removed` | An element is deleted | `element` |
| `element.moved` | A drag ends in a new stored position | `elementId`, `previousPosition`, `nextPosition` |
| `element.parentChanged` | An element enters or leaves an inline sub-process | `elementId`, `previousParentId?`, `nextParentId?` |
| `element.idChanged` | An element's id changes | `oldId`, `newId`, `hostRef` |
| `element.propertiesChanged` | Name, task type, or a standard BPMN property changes | `elementId`, `hostRef`, `changes` |
| `connection.added` | A sequence flow is created | `connection` |
| `connection.removed` | A sequence flow is deleted | `connection` |
| `connection.idChanged` | A flow's id changes | `oldId`, `newId` |
| `connection.propertiesChanged` | A flow's name, condition, or default flag changes | `connectionId`, `changes` |
| `process.propertiesChanged` | Process id, name, executable flag or namespace changes | `changes` |
| `diagram.replaced` | New diagram or BPMN import | `process`, `elements`, `connections` |
| `selection.changed` | The set of selected elements and flows changes | `elementIds`, `connectionIds`, `previous` |
| `history.undo` | An undo step contains host changes | `entries` (state to restore) |
| `history.redo` | A redo step contains host changes | `entries` (state to restore) |
| `history.changed` | Undo or redo becomes available or unavailable | `canUndo`, `canRedo` |

An element snapshot (`element`, and each of `diagram.replaced`'s `elements`) holds `id`, `type`, `bpmnType`, `hostRef`, `name`, `position`, `size`, `properties` and `parentId`. Each entry of `changes` is `{ key, oldValue, newValue }`, where `key` is `name`, `type`, a property name (`duration`, `dateTime`, `messageName`, `calledElement`), a flow field (`conditionExpression`, `isDefault`) or a process field. A removed property has `newValue: undefined`.

`cause` says where the change came from:

| Cause | Source |
| --- | --- |
| `edit` | The user, on the canvas or in the properties panel |
| `host` | A command on the editor handle |
| `undo`, `redo` | Undo or redo, from any source |
| `new`, `import` | New diagram or BPMN import |

In one transaction, events come in this order: id changes, `connection.removed`, `element.removed`, `element.parentChanged`, `element.moved`, element, connection and process `propertiesChanged`, `element.added`, `connection.added`. Id changes come first, so every later event uses the new ids. `selection.changed` and `history.changed` follow the change that caused them, with the same cause.

Properties panel edits are committed 500 ms after the user stops typing, or straight away on blur or Enter. One commit is one undo step and one `propertiesChanged` event, not one per keystroke. Pending edits are always committed before an undo, a redo, a host command, or an export.

### Form modes

- **`schema`** (default): the editor's properties panel edits the id, name, and standard BPMN properties, and the editor publishes every change. Use this when the host only needs the flow and its standard properties.
- **`host`**: the panel is hidden. The host shows its own form for the selected element (listen to `selection.changed`), and writes standard BPMN fields back with `updateElement`, `updateConnection` and `updateProcess`. The host's own data stays in the host, and the host records it in the editor's undo history with `recordChange`.

### Commands

```ts
interface BpmnEditorHandle {
  subscribe(type: CanvasEventType | '*', handler: (event: CanvasEvent) => void): () => void;

  // Read. Each call returns a copy.
  getElement(id: string): ElementSnapshot | null;
  getConnection(id: string): ConnectionSnapshot | null;
  getDiagram(): DiagramReplacedDetail; // { process, elements, connections }
  getSelection(): SelectionIds;        // { elementIds, connectionIds }

  // Write. Each successful call is one undo step and publishes events with cause "host".
  updateElement(id: string, patch: ElementPatch): CommandResult;
  updateConnection(id: string, patch: ConnectionPatch): CommandResult;
  updateProcess(patch: ProcessPatch): CommandResult;
  select(ids: Partial<SelectionIds>): CommandResult; // not an undo step

  // Undo and redo
  recordChange(entry: HostHistoryEntry): CommandResult;
  transaction(fn: () => void): void;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;

  // Palette (see "Load a palette at runtime")
  loadPalette(document: unknown): PaletteLoadResult; // object or JSON string
}
```

Patches:

- `ElementPatch`: `id`, `name`, `type` (task to task only, and never for an element with a `hostRef`), `properties`. Properties are merged into the current ones; a key set to `undefined` is removed. Only the standard properties of the element's type are accepted.
- `ConnectionPatch`: `id`, `name`, `conditionExpression`, `isDefault`. Setting `isDefault: true` clears the default flag on the gateway's other flows.
- `ProcessPatch`: `id`, `name`, `isExecutable`, `targetNamespace`.

A command returns `{ ok: true }` or `{ ok: false, error: { code, message } }`. A failed command changes nothing.

| Code | Meaning |
| --- | --- |
| `not_found` | No element or connection with that id |
| `duplicate_id` | The new id is already used in the diagram |
| `invalid_id` | The new id is not a valid XML id (start with a letter or `_`, then letters, digits, `_`, `.` or `-`) |
| `type_locked` | The element has a `hostRef`, so its type cannot change |
| `invalid_type` | Only a task can change type, and only to another task type |
| `invalid_property` | The property is not a standard property of the element's type |
| `not_cloneable` | `recordChange` data cannot be copied with `structuredClone` |

A command that changes nothing publishes nothing and creates no undo step. Commands can be called from inside an event handler; their events are delivered after the current batch.

```ts
const result = editor.updateElement('Task_1', { id: 'ChargeCard', name: 'Charge card' });
if (!result.ok) showError(result.error.message);
```

### Undo and redo

The editor keeps **one undo timeline** for the user's canvas edits, the panel edits, the host's commands, and the host's own data changes. Undo always reverts the most recent change, wherever it came from. The host does not keep a separate undo stack.

**Record a host change.** When the host changes its own data for an element, it calls `recordChange` with the value before and after:

```ts
function saveRetries(elementId: string, retries: number) {
  const before = hostData.get(elementId);
  const after = { ...before, retries };
  hostData.set(elementId, after);
  editor.recordChange({ elementId, label: 'Change retries', before, after });
}
```

The editor copies `before` and `after` with `structuredClone`, so later changes to the host's objects cannot change history. Use plain data (no functions or class instances); anything else fails with `not_cloneable`. `recordChange` is one undo step. It does not publish an event by itself, but it can enable undo (`history.changed`).

**Apply undo and redo.** When an undo or redo step contains host changes, the editor publishes `history.undo` or `history.redo` with the state the host should set. The host applies it and must not call `recordChange` for it:

```ts
editor.subscribe('history.undo', ({ detail }) => {
  for (const entry of detail.entries) hostData.set(entry.elementId!, entry.state as ChargeCardSettings);
});
editor.subscribe('history.redo', ({ detail }) => {
  for (const entry of detail.entries) hostData.set(entry.elementId!, entry.state as ChargeCardSettings);
});
```

- On undo, `entries` are newest first, and `state` is each change's `before` value.
- On redo, `entries` are oldest first, and `state` is each change's `after` value.

Event order in one undo or redo (one `transactionId`, cause `undo` or `redo`):

- **Undo**: `history.undo` first, then the diagram events that revert the step. The host restores its data before it sees, for example, `element.added` for an element that comes back.
- **Redo**: the diagram events first, then `history.redo`. The element exists again before the host sets its data.

**Group changes.** Everything inside `transaction(fn)` becomes one undo step, and its diagram events share one `transactionId`. Use it when one host action changes both the diagram and host data:

```ts
editor.transaction(() => {
  editor.updateElement(elementId, { name: 'Charge card (EUR)' });
  editor.recordChange({ elementId, label: 'Set currency', before, after });
});
```

A nested `transaction` joins the outer one. Undo and redo are ignored while a transaction is open. The diagram events are published when `fn` returns.

**Host undo buttons and shortcuts.** Call `editor.undo()` and `editor.redo()` from the host's own buttons or menus, and use `canUndo()`, `canRedo()` or the `history.changed` event to enable them:

```ts
editor.subscribe('history.changed', ({ detail }) => {
  setUndoEnabled(detail.canUndo);
  setRedoEnabled(detail.canRedo);
});
```

The editor's shortcuts only work while focus is inside the editor. When focus is in the host's form, bind `Cmd/Ctrl+Z` in the host and call `editor.undo()`, or set `keyboardShortcuts={false}` and handle every shortcut in the host. Leave text fields alone so the browser's own text undo keeps working there.

**Limits.** The timeline keeps 50 steps, host changes included. A new diagram or an import clears it. Selection is never an undo step: undo and redo keep the current selection.

**Worked example.** The user places "Charge card", the host form sets retries to 5, and the user renames the element:

| # | Action | Events |
| --- | --- | --- |
| 1 | User drops "Charge card" | `element.added` (`edit`, `hostRef: 'billing.chargeCard'`), `selection.changed`, `history.changed` |
| 2 | Host form: retries 3 to 5, `recordChange` | none for the diagram |
| 3 | User renames `ServiceTask_1` to `ChargeCard` in the panel | `element.idChanged` (`edit`) |
| 4 | Undo | `element.idChanged` (`undo`, back to `ServiceTask_1`) |
| 5 | Undo | `history.undo` with `state: { retries: 3 }` |
| 6 | Redo | `history.redo` with `state: { retries: 5 }` |
| 7 | Undo, Undo | `history.undo` (`retries: 3`), then `element.removed` (`undo`) |

### What the host does not configure yet

There is no single application configuration file prop. Theme and validation rules are still owned by the editor.

## How to Add a New Element Type

For example, to add a **User Task** (`bpmn:UserTask`):

1. **Extend the internal model (`src/model/`)**:
   - Add `'userTask'` to `BpmnNodeType` in `src/model/types.ts`.
   - Register its metadata (label, category, default size, ID prefix, incoming/outgoing rules, default properties) in `NODE_TYPE_REGISTRY` in `src/model/registry.ts`.

2. **Extend the BPMN conversion layer (`src/bpmn/`)**:
   - Add a `NodeConverter` entry for `'userTask'` / `'bpmn:UserTask'` in `NODE_CONVERTERS` in `src/bpmn/converters.ts`.
   - Several element kinds can share one BPMN tag. Timer, Schedule and Message all use `bpmn:IntermediateCatchEvent`, so each converter sets `eventDefinition` (`timer`, `schedule` or `message`). The importer picks the converter from the event definition.
   - Add a fixture under `src/bpmn/__fixtures__/` and a round-trip test in `src/bpmn/__tests__/`.

3. **Add the React Flow UI (`src/editor/`)**:
   - Create `src/editor/nodes/UserTaskNode.tsx` and register it in `nodeTypes` (`src/editor/nodes/index.ts`).
   - Add a description in `DESCRIPTIONS` in `src/editor/elementTypes.ts`, and a default icon in `DEFAULT_ICON_BY_NODE_TYPE` in `src/palette/defaults.ts`.
   - Add an element to a palette: either in `src/palette/defaultPalette.json` (the built-in palette), or through the Add element dialog in the editor.
   - Add any element-specific fields in `PropertiesPanel.tsx`.
   - Elements that contain other elements (such as the inline sub-process) use `parentId` on the model node. Their positions are absolute in the model and relative to the frame in React Flow (`src/editor/modelAdapter.ts`).
