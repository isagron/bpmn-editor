# BPMN Editor

A modern, browser-only workflow builder built with **React Flow**, **bpmn-moddle**, **Tailwind CSS**, and **TypeScript** that imports and exports standard **BPMN 2.0 XML**. Engine-specific extension attributes can be layered on downstream via a dedicated adapter.

## Features (Phase 1 MVP)

- **Elements**: Start Event, End Event, Service Task, User Task, Exclusive Gateway, Parallel Gateway, Multi Router (inclusive gateway), Event-Based Gateway, Timer, Schedule and Message events, Nested Workflow (call activity), Inline Sub-Process (frame), and Sequence Flows.
- **Palette**: Configured by a JSON document (folders and elements, color inheritance, custom SVG icons up to 20 KB). Import and export it from the palette panel, and add elements or categories there.
- **Validation**: The editor validates after every change, marks invalid elements and lists all issues under Validate. Clicking the mark on an element lists that element's issues. The host can configure rules per element type and for the whole workflow (see "Validation" below and `fsd/epic-validations.md`).
- **Canvas**: Drag-and-drop palette with search, `Cmd+K` command palette, add a connected element from the `+` button on any element, set a gateway's default flow directly on the canvas, move, connect, delete, snap-to-grid, minimap, zoom/fit, and undo/redo (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`).
- **Connection rules**: Smooth-step edges; prevents incoming flows to Start Events, outgoing flows from End Events, self-loops, and flows that cross an inline sub-process boundary.
- **Add connected elements**: Hover over or select an element to see its `+` button. Click it, open a category or search, and pick a palette element to add it on that side with a connection. The element keeps the palette entry's name, color, `hostRef` and gateway mode, and stays inside the same sub-process, which grows when needed. Both are one undo step and one change notification. On an Event-Based Gateway the menu offers only the types its outgoing rule allows, by default Timer, Schedule and Message. Drag from the same button to connect to an existing element.
- **Properties panel**:
  - Process: `id`, `name`, `isExecutable`.
  - All elements: `id` (with inline validation), `name`.
  - Timer: ISO 8601 `duration` with a readable preview. Schedule: `date-time` picker that stores an ISO 8601 value with its time-zone offset. Message: required `message name`, shared by events with the same name.
  - Nested Workflow: required `called process ID`.
  - Parallel Gateway and Multi Router: fork or join mode, also switchable from the menu above the element.
  - Sequence Flow: `conditionExpression` and `default` flow toggle on Exclusive Gateways and Multi Routers.
- **Import / Export**: Imports and exports standard BPMN 2.0 XML including BPMNDI shapes and waypoints. Classic BPMN shapes that are smaller than the editor cards grow to the drawn size, and overlapping elements move apart. Diagrams already laid out for this editor round-trip without moving.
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

Build the embeddable library:

```bash
npm run build:lib
```

This writes an npm package to `dist-lib/` with the JavaScript bundle, a scoped stylesheet and type declarations. React and React DOM come from the host; all other dependencies are bundled. Install it from a host app with `npm install /path/to/bpmn-editor/dist-lib`.

## Architecture

The codebase is split into three decoupled layers so that BPMN XML parsing/serialization has no React dependency and new element types can be added cleanly:

```text
src/
├── model/          # Pure internal graph model (no React, no bpmn-moddle)
│   ├── types.ts        # BpmnDiagram, BpmnNode, BpmnEdge, ProcessMeta
│   ├── registry.ts     # NODE_TYPE_REGISTRY (metadata, sizes, ID prefixes, connection flags)
│   ├── validation.ts   # Connection rules (validateConnection) and diagram rules (validateDiagram)
│   ├── validationConfig.ts # Host validation configuration and defaults
│   ├── gatewayMode.ts  # Fork and join modes
│   ├── graphRules.ts   # Reachability and loop detection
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
│   ├── validationState.ts  # Published validation state and change notifications
│   ├── historyModel.ts     # Pure undo timeline: diagram states plus recorded host changes
│   ├── useHistory.ts       # React wrapper around the history model (synchronous reads)
│   ├── commitRegistry.ts   # Debounced panel edits; flushed before undo, redo, commands, export
│   ├── connectedElement.ts # Filtering and placement for elements added from the "+" button
│   ├── AddConnectedElementMenu.tsx # Categorized element menu opened by the "+" button
│   ├── nodes/              # Workflow node components, including the sub-process frame
│   ├── icons/              # Icon library: Lucide names, custom SVG masks, icon picker
│   └── edges/              # Smooth-step SequenceFlowEdge with a default flow control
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
import { BpmnEditor, type BpmnEditorHandle, type PaletteConfig } from 'bpmn-editor';
import 'bpmn-editor/style.css';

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
    <div style={{ height: 600 }}>
      <BpmnEditor
        ref={editorRef}
        paletteConfig={palette}
        formMode="schema"
        keyboardShortcuts
      />
    </div>
  );
}
```

The editor fills its parent element, so give the parent a height. Dialogs, toasts and dark mode stay inside the editor. The library stylesheet only applies within the editor's root element (`.bpmn-editor`).

| Prop | Default | Purpose |
| --- | --- | --- |
| `paletteConfig` | editor's saved palette | The palette document. See below. |
| `formMode` | `'schema'` | `'schema'`: the editor shows its properties panel. `'host'`: the panel is hidden and the host edits element data through commands. |
| `keyboardShortcuts` | `true` | `false` registers no keyboard shortcuts, so the host can bind its own keys. |
| `ui` | every control visible | Which palette and toolbar controls the user can see. Hidden controls stay available to the host through the handle. |
| `actions` | none | Host actions in the palette menu, the category menus and the toolbar. See below. |
| `elementStates` | none | Custom states that can be shown as badges on elements. See "Element states". |
| `mode` | `'editor'` | `'editor'`: the current builder canvas. `'execution'`: view-only progress canvas. See "Execution mode". |
| `extensionNamespace` | `bpe`, `https://bpmn-editor.dev/schema/1.0` | XML namespace of the `hostRef` and `taskType` attributes. See "Extension namespace". |
| `validationConfig` | editor defaults | Validation rules, as an object or a JSON string. See "Validation". |
| `onValidationConfigError` | logs the errors | Called when the `validationConfig` prop is rejected. |

When shortcuts are on, `Cmd/Ctrl+K`, `Cmd/Ctrl+Z` and `Cmd/Ctrl+Shift+Z` (or `Ctrl+Y`) only act while focus is inside the editor. In text fields, `Cmd/Ctrl+Z` stays with the browser's own text undo.

`Delete` and `Backspace` remove the selection, and the keys of open dialogs apply, only while the user is working in the editor. Keys pressed in the host page are ignored.

`ui.palette` can hide `addElement`, `importPalette`, `exportPalette` and `addCategory`. `ui.toolbar` can hide `addNode`, `importDiagram`, `exportDiagram`, `validate`, `eventLog` and `theme`. `ui.toolbar.visible: false` hides the whole menu bar, including the workflow name, and counts as hiding each of its controls. Hiding `addNode` also removes the add commands from the command palette. The `+` button on elements keeps offering the palette's elements. Hiding `addElement` also removes "New Action in palette...". Hiding `theme` also removes the theme command. `Cmd/Ctrl+K` still opens the command palette. The host can still call `newDiagram`, `importDiagram`, `exportDiagram`, `updateProcess` and `loadPalette`.

A later change to a prop updates the running editor. `paletteConfig`, `actions`, `mode` and `validationConfig` are described in their sections. `formMode`, `keyboardShortcuts`, `ui`, `elementStates` and `extensionNamespace` work the same way: pass a new value and the canvas follows. Removing `paletteConfig` returns to the editor's saved palette. Removing `validationConfig` restores the default rules.

### Add host actions

```tsx
<BpmnEditor
  ref={editorRef}
  actions={{
    palette: [{ id: 'refresh', label: 'Refresh catalog', icon: 'RefreshCw' }],
    category: [{ id: 'rename', label: 'Rename', icon: 'Pencil' }],
    toolbar: [{ id: 'deploy', label: 'Deploy', icon: 'Rocket' }, { label: 'Help' }],
  }}
/>

editor.subscribe('action.triggered', ({ detail }) => {
  // detail: { actionId, label, menu, categoryId?, categoryLabel?, elementId?, hostRef? }
});
```

`label` is required. `id` is optional, must be unique within its menu, and defaults to the label. `icon` is optional and takes a palette icon name, one of `ACTION_ICON_NAMES` (`Save`, `Plus`, `Pencil`, `Trash2`, `Copy`, `RefreshCw`, `Download`, `Upload`, `Rocket`, `Share2`, `Info`, `Eye`, `ExternalLink`, `Link`, `Search`, `History`, `Check`, `CircleHelp`, `Star`, `Archive`), `custom:<iconId>` for a custom palette icon, or SVG markup of up to 20 KB. Actions without a label or with a repeated id are skipped, and unsupported icons are left out, each with a console warning.

- `palette`: a "..." menu in the palette header.
- `category`: a "..." menu on every category and nested folder. The event includes `categoryId` and `categoryLabel`.
- `toolbar`: buttons in the menu bar. Buttons that do not fit move into a "..." menu. They are hidden together with the bar by `ui.toolbar.visible: false`.

Clicking an action only publishes `action.triggered`, with cause `edit`. Pending property edits are committed first. Pass a new `actions` object to change the menus. For actions on single elements, see "Element actions".

### Element actions

Every element type can have custom actions in the menu that floats above it on hover or selection. Each action is an icon button, and its label is the tooltip and accessible name. The menu shows the mode switch of parallel and inclusive gateways first, then the custom actions, then Delete. These built-in actions are always there.

Declare actions on a palette entry to give them to every element placed from it:

```json
{
  "id": "email",
  "label": "Send email",
  "bpmnType": "bpmn:ServiceTask",
  "icon": "Mail",
  "hostRef": "notify.email.v1",
  "actions": [
    { "id": "send-test", "label": "Send test email", "icon": "Send" }
  ]
}
```

| Field | Required | Purpose |
| --- | --- | --- |
| `label` | Yes | Tooltip and accessible name of the icon. |
| `icon` | Yes | Any icon a host action accepts: a palette icon name, one of `ACTION_ICON_NAMES`, `custom:<iconId>`, or SVG markup of up to 20 KB. |
| `id` | No | Identifier reported in the event, unique within the element. Defaults to the label. |

- The palette entry needs a `hostRef`. Placed and imported elements find their actions through it, so loading another palette updates the actions of elements already on the canvas.
- Actions appear in the order of the list.
- An invalid action rejects the whole palette, with the path of the problem such as `categories[0].children[1].actions[0].icon`. A `custom:` icon must exist in the icon library or in the document's `customIcons`. Exporting the palette embeds the custom icons its actions use.
- The Actions section of the Add element dialog creates the same configuration.

To set the actions of one element, of any type and with or without a `hostRef`:

```ts
editor.setElementActions('Task_1', [{ id: 'retry', label: 'Retry', icon: 'RefreshCw' }]);
editor.setElementActions('Task_1', []);   // only the built-in actions
editor.setElementActions('Task_1', null); // back to the palette actions
```

`setElementActions` replaces all custom actions of the element and returns `invalid_actions` for an invalid list. It follows the same lifecycle as `setElementFields`: no undo step, nothing in the BPMN file, kept through id changes and undo of a deletion, and cleared by `newDiagram` and `importDiagram`.

Clicking an action commits pending edits and publishes `action.triggered`. The selection stays as it is.

```ts
editor.subscribe('action.triggered', ({ detail }) => {
  // { actionId: 'send-test', label: 'Send test email', menu: 'element', elementId: 'Task_1', hostRef: 'notify.email.v1' }
  if (detail.menu === 'element' && detail.actionId === 'send-test') {
    sendTestEmail(editor.getElement(detail.elementId));
  }
});
```

`hostRef` is `null` for an element without one. If a pending edit changed the element's id, `elementId` is the new id.

### Element states

The host can mark elements with its own states, such as "deprecated". Declare the supported states in the `elementStates` prop, then show or hide them per element:

```tsx
<BpmnEditor
  ref={editorRef}
  elementStates={[
    { id: 'deprecated', label: 'Deprecated', icon: 'Archive', color: 'danger' },
    { id: 'beta', label: 'Beta', icon: 'Star', color: '#f59e0b' },
  ]}
/>

editor.addElementState('Task_1', 'deprecated');
editor.removeElementState('Task_1', 'deprecated');
```

| Field | Purpose |
| --- | --- |
| `id` | Identifier used in the commands, unique in the list. |
| `label` | Tooltip and accessible name of the badge. |
| `icon` | Any icon a host action accepts: a palette icon name, one of `ACTION_ICON_NAMES`, `custom:<iconId>`, or SVG markup of up to 20 KB. |
| `color` | Optional color of the icon and the badge border. Takes the same values as a palette `color`: a design token such as `danger`, which follows light and dark mode, or a hex value. Defaults to a neutral color. |

- `id`, `label` and `icon` are required. Invalid entries and repeated ids are skipped with a console warning. An invalid `color` is left out and the state keeps the default color.
- Each state is a badge on the top-left corner of the element. An element of any type can show several states, side by side in the order they were declared.
- Badges are display-only. Clicking one acts on the element and publishes no event of its own. They are included in `exportSvg`.
- Adding a state that is already shown, or removing one that is not, succeeds and changes nothing. An undeclared state returns `unknown_state`.
- States follow the same lifecycle as `setElementActions`: no undo step, no event, nothing in the BPMN file, kept through id changes and undo of a deletion, and cleared by `newDiagram` and `importDiagram`. Set them again when `diagram.replaced` arrives.

### Execution mode

The canvas has two modes. Editor mode is the default and keeps today's builder. Execution mode is view-only and draws a host-supplied overlay. The editor does not run BPMN. Testing is a host screen, for example a dialog that embeds a second `BpmnEditor` in execution mode with the same diagram.

```tsx
<BpmnEditor ref={builderRef} />

<BpmnEditor
  ref={runnerRef}
  mode="execution"
  formMode="host"
  keyboardShortcuts={false}
/>

runnerRef.current?.importDiagram(xml).then(() => {
  runnerRef.current?.setExecutionOverlay({
    workflow: { state: 'paused', label: 'Waiting for user' },
    elements: {
      StartEvent_1: { state: 'completed' },
      Task_1: { state: 'waiting', iteration: 2, retry: 1 },
    },
    path: ['Flow_1'],
  });
});
```

| Command | Purpose |
| --- | --- |
| `setMode('editor' \| 'execution')` | Switch the running instance. Overlay data stays stored. |
| `getMode()` | Current mode. |
| `setWorkflowExecution(value \| null)` | Workflow state and optional host label. `null` hides the indicator. |
| `setElementExecution(id, value \| null)` | Replace one element's overlay. `null` clears it. |
| `setConnectionOnPath(id, onPath)` | Mark or clear a taken sequence flow. |
| `setExecutionOverlay(overlay \| null)` | Replace the whole overlay. `null` clears it. |
| `getExecutionOverlay()` | Overlay last set, including in editor mode. |

```ts
interface WorkflowExecution {
  state: 'inProgress' | 'paused' | 'completed' | 'failed' | 'terminated';
  label?: string; // omitted values use the default label of `state`
}

interface ElementExecution {
  state?: 'inProgress' | 'waiting' | 'completed' | 'failed' | null;
  iteration?: number | null;
  retry?: number | null;
}

interface ExecutionOverlay {
  workflow: WorkflowExecution | null;
  elements: Record<string, ElementExecution>;
  path: string[];
}
```

- Overlay writes are not undo steps, publish no canvas events, and are not saved in the BPMN file. They stay stored in both modes and are drawn only in execution mode.
- Unknown element or connection ids return `not_found`. Unknown states, empty labels, and non-integer or negative counts return `invalid_execution`.
- Overlay data follows `element.idChanged`, `connection.idChanged`, deletion, and undo restore. `newDiagram` and `importDiagram` clear it, so the host sets it again after load.
- Iteration shows from `2`. Retry shows from `1`. Missing, `0`, and iteration `1` show nothing. An element with no overlay stays visually unchanged.
- In execution mode the user can pan, zoom, fit the view, use the minimap, and select. Selection still publishes `selection.changed`. Dragging, connecting, dropping, resizing, deleting, the `+` button, default-flow controls, inline rename, the command palette, undo, and redo do nothing.
- Hidden chrome and decorations: palette, toolbar, properties panel, command palette, snap-to-grid, validation marks, host state badges, field lists, link glow, action menus, and connection handles. Element names, gateway marks, flow names, conditions, and default-flow pills stay visible.
- Diagram-changing handle commands return `read_only`: `updateElement`, `updateConnection`, `updateProcess`, `undo`, `redo`, `recordChange`, and `transaction`. `select`, `scrollToElement`, reads, `newDiagram`, `importDiagram`, export, and overlay commands still work.

A later `mode` prop change, or `setMode`, updates the running instance. Switching back to editor mode restores editing.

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
| `taskDefinition` | Optional `external` on `bpmn:ServiceTask`, for an external task. |
| `hostRef` | Optional. The host's identifier for what this element represents. Copied onto every element placed from this entry. |
| `gatewayMode` | Optional `fork` or `join` for `bpmn:ParallelGateway` and `bpmn:InclusiveGateway`. Defaults to `fork`. |
| `inputs`, `outputs` | Optional fields shown on the canvas. See "Input and output fields". |
| `actions` | Optional custom actions in the element's menu. Requires `hostRef`. See "Element actions". |
| `icon` | A Lucide name (for example `"Play"`) or `custom:<iconId>`. |
| `color`, `defaultName` | Optional. Folder `color` applies to descendants unless an element sets its own. |
| `customIcons` | Optional SVGs embedded in an exported palette, so the file stays portable. |

BPMN 2.0 has no external task. The editor's `externalTask` type is declared with `bpmnType: 'bpmn:ServiceTask'` and `taskDefinition: 'external'`, and saved as a `bpmn:serviceTask` with `bpe:taskType="external"`. Its snapshots have `type: 'externalTask'` and `bpmnType: 'bpmn:ServiceTask'`.

An event-based gateway (`eventBasedGateway`) is declared with `bpmnType: 'bpmn:EventBasedGateway'` and saved as a `bpmn:eventBasedGateway`. It has no properties, no fork or join mode and no default flow. The editor treats it as the standard exclusive form, so the `instantiate` and `eventGatewayType` attributes of an imported gateway are not kept.

Rules for `hostRef`:

- It must be a non-empty string and unique across the palette. A palette that breaks this is rejected, and the editor keeps the last valid palette and shows the errors.
- Elements without a `hostRef` are plain BPMN elements (start, end, gateways). Their `hostRef` in events is `null`.
- The type of an element with a `hostRef` is locked: the panel hides the type selector, and `updateElement(id, { type })` fails with `type_locked`.
- `hostRef` is saved in the BPMN XML as `bpe:hostRef` (namespace `https://bpmn-editor.dev/schema/1.0`), so a round trip keeps it. Other BPMN tools ignore the attribute. The host can choose another namespace (see "Extension namespace").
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

### Extension namespace

The editor saves `hostRef` and `taskType` as attributes in an extension namespace. By default that is `bpe` with `https://bpmn-editor.dev/schema/1.0`. To use your own:

```tsx
<BpmnEditor extensionNamespace={{ uri: 'https://example.com/bpmn', prefix: 'acme' }} />
```

```xml
<bpmn:definitions xmlns:acme="https://example.com/bpmn" ...>
  <bpmn:serviceTask id="Task_1" acme:taskType="external" acme:hostRef="users.details.v1" />
```

- `uri` is required and must be an absolute URI, such as `https://example.com/bpmn` or `urn:example:bpmn`. Keep it stable: files exported under an earlier custom URI lose these attributes on import.
- `prefix` is optional and defaults to `bpe`. It only affects how exported files look, because import finds the attributes by URI.
- Import also reads the default namespace, so files exported before you set your own keep their attributes. The next export writes them in your namespace. When an element has a value in both, yours wins.
- The setting applies to `importDiagram`, `exportDiagram` and the toolbar's Import and Export buttons. It is separate from the process `targetNamespace`.
- BPMN and XML namespaces and prefixes (`bpmn`, `bpmn2`, `bpmndi`, `dc`, `di`, `xsi`, `xsd`, `xs`, `tns` and anything starting with `xml`) are reserved. With an invalid value, import and export fail with the reason, so no file is written or read with the wrong namespace.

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
| `connection.added` | A sequence flow is created | `connection`, `source`, `target` |
| `connection.removed` | A sequence flow is deleted | `connection`, `source`, `target` |
| `connection.idChanged` | A flow's id changes | `oldId`, `newId` |
| `connection.propertiesChanged` | A flow's name, condition, or default flag changes | `connectionId`, `changes` |
| `process.propertiesChanged` | Process id, name, executable flag or namespace changes | `changes` |
| `diagram.replaced` | New diagram or BPMN import | `process`, `elements`, `connections` |
| `selection.changed` | The set of selected elements and flows changes | `elementIds`, `connectionIds`, `previous` |
| `history.undo` | An undo step contains host changes | `entries` (state to restore) |
| `history.redo` | A redo step contains host changes | `entries` (state to restore) |
| `history.changed` | Undo or redo becomes available or unavailable | `canUndo`, `canRedo` |
| `action.triggered` | The user clicks a host action | `actionId`, `label`, `menu` (`palette`, `category`, `toolbar` or `element`), `categoryId?`, `categoryLabel?`, and for `element` `elementId`, `hostRef` |
| `element.fieldClicked` | The user clicks an input or output field | `elementId`, `hostRef`, `direction` (`input` or `output`), `name` |

An element snapshot (`element`, and each of `diagram.replaced`'s `elements`) holds `id`, `type`, `bpmnType`, `hostRef`, `name`, `position`, `size`, `properties` and `parentId`. Each entry of `changes` is `{ key, oldValue, newValue }`, where `key` is `name`, `type`, a property name (`duration`, `dateTime`, `messageName`, `calledElement`, `gatewayMode`), a flow field (`name`, `conditionExpression`, `isDefault`) or a process field. A removed property has `newValue: undefined`.

`source` and `target` in `connection.added` and `connection.removed` describe the two connected elements, so the host does not need to call `getElement`. Each holds `element` (an element snapshot), `removed`, and `incoming` and `outgoing`, the ids of that element's connections after the whole transaction. When the same transaction removed the element, `removed` is true, `element` is its last state and both lists are empty. This is known before the matching `element.removed` arrives. An endpoint is `null` only if the diagram has no element with that id.

`cause` says where the change came from:

| Cause | Source |
| --- | --- |
| `edit` | The user, on the canvas, in the properties panel or on a host action |
| `host` | A command on the editor handle |
| `undo`, `redo` | Undo or redo, from any source |
| `new`, `import` | New diagram or BPMN import |

In one transaction, events come in this order: id changes, `connection.removed`, `element.removed`, `element.parentChanged`, `element.moved`, element, connection and process `propertiesChanged`, `element.added`, `connection.added`. Id changes come first, so every later event uses the new ids. `selection.changed` and `history.changed` follow the change that caused them, with the same cause.

Properties panel edits are committed 500 ms after the user stops typing, or straight away on blur or Enter. One commit is one undo step and one `propertiesChanged` event, not one per keystroke. Pending edits are always committed before an undo, a redo, a host command, or an export.

### Form modes

- **`schema`** (default): the editor's properties panel edits the id, name, and standard BPMN properties, and the editor publishes every change. Use this when the host only needs the flow and its standard properties.
- **Flow labels**: users can also label a sequence flow directly on the canvas. Double-click the flow or its label to open an input at its midpoint. Enter or clicking elsewhere saves, Escape cancels, and clearing the input removes the label. Each change is one undo step and publishes `connection.propertiesChanged`. The host sets the same label with `updateConnection(id, { name })`, where an empty string removes it. A flow shows its label, or its condition when it has no label.
- **`host`**: the panel is hidden. The host shows its own form for the selected element (listen to `selection.changed`), and writes standard BPMN fields back with `updateElement`, `updateConnection` and `updateProcess`. The host's own data stays in the host, and the host records it in the editor's undo history with `recordChange`.

### Commands

```ts
interface BpmnEditorHandle {
  subscribe(type: CanvasEventType | '*', handler: (event: CanvasEvent) => void): () => void;
  subscribeToChanges(handler: (change: ChangeNotification) => void): () => void;

  // Read. Each call returns a copy.
  getElement(id: string): ElementSnapshot | null;
  getConnection(id: string): ConnectionSnapshot | null;
  getDiagram(): DiagramReplacedDetail; // { process, elements, connections }
  getSelection(): SelectionIds;        // { elementIds, connectionIds }
  getValidationState(): DiagramValidation;

  // Write. Each successful call is one undo step and publishes events with cause "host".
  updateElement(id: string, patch: ElementPatch): CommandResult;
  updateConnection(id: string, patch: ConnectionPatch): CommandResult;
  updateProcess(patch: ProcessPatch): CommandResult;
  select(ids: Partial<SelectionIds>): CommandResult; // not an undo step
  setElementErrors(id: string, errors: string[]): CommandResult; // not an undo step
  setWorkflowErrors(errors: string[]): CommandResult;            // not an undo step
  setElementFields(id: string, fields: ElementFields | null): CommandResult; // not an undo step
  setFieldErrors(id: string, errors: FieldErrors): CommandResult; // not an undo step
  setFieldLinks(id: string, links: FieldLinks): CommandResult;   // not an undo step
  setElementActions(id: string, actions: ElementAction[] | null): CommandResult; // not an undo step
  addElementState(id: string, stateId: string): CommandResult;    // not an undo step
  removeElementState(id: string, stateId: string): CommandResult; // not an undo step
  scrollToElement(id: string): CommandResult;        // centers the view, keeps the zoom
  setMode(mode: CanvasMode): CommandResult;
  getMode(): CanvasMode;
  setWorkflowExecution(value: WorkflowExecution | null): CommandResult;
  setElementExecution(id: string, value: ElementExecution | null): CommandResult;
  setConnectionOnPath(id: string, onPath: boolean): CommandResult;
  setExecutionOverlay(overlay: ExecutionOverlay | null): CommandResult;
  getExecutionOverlay(): ExecutionOverlay;

  // Diagram lifecycle
  newDiagram(): void;
  importDiagram(xml: string): Promise<CommandResult>;
  exportDiagram(): Promise<string>; // BPMN XML
  exportSvg(): Promise<string>; // SVG image of the whole workflow, centered

  // Undo and redo
  recordChange(entry: HostHistoryEntry): CommandResult;
  transaction(fn: () => void): void;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;

  // Palette (see "Load a palette at runtime")
  loadPalette(document: unknown): PaletteLoadResult; // object or JSON string

  // Validation rules (see "Validation")
  loadValidationConfig(config: ValidationConfig | string | null): ValidationConfigLoadResult;
}
```

`getElement` and `getConnection` return `null` when the id is missing. A connection snapshot holds `id`, `name`, `source`, `target`, and optionally `conditionExpression` and `isDefault`. `getDiagram` returns the same `{ process, elements, connections }` shape as `diagram.replaced`. `getSelection` returns the selected element and flow ids.

`select` replaces the selection. An omitted `elementIds` or `connectionIds` becomes an empty list, so `select({ elementIds: ['Task_1'] })` selects that element and clears selected flows. `select({})` clears the selection. A missing id returns `not_found`. `scrollToElement` centers the view on an element and keeps the current zoom.

`newDiagram` and `importDiagram` do what the toolbar's New and Import buttons do: they replace the diagram, clear the undo timeline, and publish `diagram.replaced` with cause `new` or `import`. The editor opens with a sample diagram, so call one of them after mounting to start with your own. If the XML is invalid, `importDiagram` resolves with `invalid_xml` and keeps the current diagram. `exportDiagram` commits pending panel edits and resolves with the XML; it does not download a file. `exportSvg` does the same for an SVG image of the canvas: every element is included, the diagram is centered with padding, and the current pan and zoom are left unchanged.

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
| `invalid_type` | Only a task can change type, and only to another task type. Also returned for fields on an unsupported type |
| `invalid_property` | The property is not a standard property of the element's type, or `gatewayMode` has another value |
| `not_cloneable` | `recordChange` data cannot be copied with `structuredClone` |
| `invalid_xml` | `importDiagram` could not read a BPMN process from the XML |
| `invalid_errors` | `setElementErrors` and `setWorkflowErrors` need an array of non-empty messages, and `setFieldErrors` a map of them |
| `invalid_fields` | `setElementFields` got a malformed object, an empty or repeated name, or an empty type |
| `invalid_actions` | `setElementActions` got something other than an array or `null`, or an action with a missing label, a missing or unsupported icon, or an empty or repeated id |
| `invalid_links` | `setFieldLinks` got a malformed object or link, or a link to the element's own output |
| `unknown_state` | `addElementState` or `removeElementState` got a state that `elementStates` does not declare |
| `invalid_execution` | An overlay command got an unknown state, an empty workflow label, or a count that is not a non-negative integer |
| `read_only` | A diagram-changing command was called while the instance is in execution mode |

A command that changes nothing publishes nothing and creates no undo step. Commands can be called from inside an event handler; their events are delivered after the current batch.

```ts
const result = editor.updateElement('Task_1', { id: 'ChargeCard', name: 'Charge card' });
if (!result.ok) showError(result.error.message);
```

### Mark elements or the workflow invalid

The host can report problems in the data it owns, such as a missing required property:

```ts
editor.setElementErrors('Task_1', ['Amount is required.', 'Currency is required.']);
editor.setElementErrors('Task_1', []); // valid again
editor.setWorkflowErrors(['The workflow has no owner.']); // belongs to no element
```

Each call replaces that element's host errors. They appear with the editor's own validation issues: on the element, in the count on the Validate button, in the Validate panel and in the export warning. The marks on elements stay visible when the Validate button or the toolbar is hidden.

Host errors are not an undo step and are not saved in the BPMN file. Changing them sends a change notification with no events. They follow the element when its id changes. Removing an element hides its errors, and undo or redo brings them back with it. `newDiagram` and `importDiagram` clear them all. When errors depend on data recorded with `recordChange`, recompute them on `history.undo` and `history.redo`.

### Input and output fields

The host can describe what an element takes in and returns. An element with fields shows a small toggle with their count. Clicking it opens a read-only list below the element, or below the title bar of a sub-process. The list shows names and optional types only. Values stay in the host and are edited in the host's form.

Fields are available on `serviceTask`, `externalTask`, `userTask`, `callActivity` and `subProcess`. Declare them on the palette entry, which then needs a `hostRef`:

```ts
{
  id: 'user-details',
  label: 'Get user details',
  bpmnType: 'bpmn:ServiceTask',
  taskDefinition: 'external',
  hostRef: 'users.details.v1',
  icon: 'Globe',
  inputs: [{ name: 'userId', type: 'string' }, { name: 'apiKey' }],
  outputs: [{ name: 'user', type: 'UserDetails' }],
}
```

- `name` is required and unique within its list. An input and an output may share a name.
- `type` is optional display text. The editor does not interpret it.
- List root-level fields only. A complex object is one field.

For fields that differ per element, such as those of a call activity, and to mark fields invalid:

```ts
editor.setElementFields('Call_1', { inputs: [{ name: 'invoiceId' }], outputs: [{ name: 'paid', type: 'boolean' }] });
editor.setElementFields('Call_1', {});   // no fields
editor.setElementFields('Call_1', null); // back to the palette fields

editor.setFieldErrors('Task_1', { inputs: { apiKey: 'API key is required.' } });
editor.setFieldErrors('Task_1', {});     // all valid again
```

- `setElementFields` replaces both lists and also works on elements without a `hostRef`.
- `setFieldErrors` replaces all field errors of the element. An invalid field gets a red border and shows its message on hover or focus.
- Each field error also counts as an error of the element, with `source: 'host'` and `field: { direction, name }`. Do not send the same message through `setElementErrors` as well. Clicking the error in the element's error list opens the fields at that field.
- An error for a name that is not a field is kept and ignored until such a field exists, so the two commands can arrive in any order.
- Both commands follow the same lifecycle as host errors: no undo step, nothing in the BPMN file, kept through id changes and undo, and cleared by `newDiagram` and `importDiagram`.

Clicking a field selects it and its element and publishes `element.fieldClicked`. When the selection changes, `selection.changed` comes first in the same transaction. The list stays open while the user works outside the canvas, so fixes in the host's form show up in place.

### Field links

When the host takes an input's value from another element's output, it can tell the editor about that dependency. The editor only displays links. Values and the way they are assigned stay in the host.

```ts
editor.setFieldLinks('Onboard_1', {
  customer: [
    { elementId: 'User_1', output: 'user' },
    { elementId: 'Charge_1', output: 'receipt' },
  ],
});
editor.setFieldLinks('Onboard_1', {}); // no links
```

- Clicking an input in the field list gives every element that supplies it a glowing border. Clicking an output does the same for every element that uses it. The selected field also lists the linked fields. The glow lasts until another field is selected or the list closes.
- Each call replaces all links of that element's inputs. Every input takes an array, also for a single source. An empty array means no links. A source repeated for one input counts once.
- Links connect root-level fields. For a complex object, list each output that fills one of its nested fields.
- Declare links on the input side only. The editor derives the reverse direction.
- Both elements must exist (`not_found`) and support fields (`invalid_type`). An input cannot link to an output of its own element (`invalid_links`).
- The editor does not check types or the order of elements in the flow. Use `setFieldErrors` to report such problems.
- A link for a field name that does not exist is kept and ignored until the field exists.
- Links follow the same lifecycle as field errors, on both ends: no undo step, no event, nothing in the BPMN file, kept through id changes and undo, and cleared by `newDiagram` and `importDiagram`. A link to a deleted source is ignored until undo brings the source back. Leave such links out when you send an updated map, and send them again when the source returns.

### Validation

The editor validates after every change. A broken rule marks the element or the workflow invalid and does not block the user. Clicking the mark on an element opens the list of its errors, including those set by the host. Only four connections are refused while drawing: a self-loop, a flow across a sub-process boundary, a flow into a Start Event and a flow out of an End Event. Export is never blocked. When the Validate button or the toolbar is hidden, workflow errors appear in an indicator on the canvas.

#### Applying a configuration

Pass `validationConfig` as a prop, or call `loadValidationConfig` at runtime. Both accept an object or a JSON string.

```tsx
<BpmnEditor
  validationConfig={{ workflow: { reachableFromStart: true, maxElements: 100 } }}
  onValidationConfigError={(errors) => console.warn(errors)}
/>
```

```ts
const result = editor.loadValidationConfig('{ "workflow": { "allowLoops": false } }');
if (!result.ok) console.warn(result.errors); // [{ path, message }]

editor.loadValidationConfig(null); // restore all defaults
```

- Every setting is optional. An omitted setting uses its default.
- Each configuration replaces the previous one as a whole. Settings from an earlier configuration are not carried over.
- A change to the content of the `validationConfig` prop replaces what `loadValidationConfig` loaded. Removing the prop restores the defaults.
- The editor revalidates the diagram as soon as a configuration is applied.
- The configuration is not saved in the BPMN file and survives `newDiagram` and `importDiagram`.

An invalid configuration is rejected as a whole, and the current one stays in effect. If the initial prop is invalid, the defaults apply. Each error has a `path`, such as `types.userTask.outgoing.max`, and a `message`. `loadValidationConfig` returns `{ ok: true }` or `{ ok: false, errors }`. A rejected prop calls `onValidationConfigError`, or logs to the console when that callback is absent. `validateValidationConfig(config)` runs the same checks without an editor.

A configuration is rejected for invalid JSON, an unknown setting or element type, a value of the wrong type, a count that is negative or fractional, a minimum above the maximum, or a limit that conflicts with a built-in rule.

#### Structure

```text
{
  "types": {
    "<type>": { "incoming": { ... }, "outgoing": { ... }, "nameRequired": false },
    "parallelGateway": { "fork": { ... }, "join": { ... } },
    "inclusiveGateway": { "fork": { ... }, "join": { ... } }
  },
  "workflow": {
    "count": { "<type>": { "min": 0, "max": null, "scope": "top" } },
    "subProcessCount": { "<type>": { "min": 0, "max": null } },
    "maxElements": null,
    "reachableFromStart": false,
    "reachesEnd": false,
    "allowLoops": true,
    "nameRequired": false
  }
}
```

Limits use two settings throughout:

| Setting | Value | Meaning |
| --- | --- | --- |
| `min` | Whole number, 0 or greater | The fewest allowed. |
| `max` | Whole number, 0 or greater, or `null` | The most allowed. `null` means unlimited. |

Set `min` and `max` to the same number to require an exact count, or `max` to `0` to allow none. When only one of them is given, the other keeps its default and the pair must still be consistent. For example, `exclusiveGateway.outgoing` defaults to a minimum of 2, so `{ "max": 1 }` alone is rejected and `{ "min": 1, "max": 1 }` is accepted.

#### Element types

Rules apply per element type, to every element of that type. Use these names wherever `<type>` appears. They differ from the `bpmnType` names used in the palette.

| Type | Element |
| --- | --- |
| `startEvent` | Start Event |
| `endEvent` | End Event |
| `userTask` | User Task |
| `serviceTask` | Service Task |
| `externalTask` | External Task |
| `exclusiveGateway` | Exclusive Gateway (Decision) |
| `parallelGateway` | Parallel Gateway |
| `inclusiveGateway` | Inclusive Gateway (Multi Router) |
| `eventBasedGateway` | Event-Based Gateway |
| `timerEvent` | Timer |
| `scheduleEvent` | Schedule |
| `messageEvent` | Message |
| `callActivity` | Call Activity (Nested Workflow) |
| `subProcess` | Inline Sub-Process |

#### Rules per element type (`types`)

Each type takes the settings below. For `parallelGateway` and `inclusiveGateway`, put them under `fork` and `join`, for example `types.parallelGateway.fork.incoming`. A gateway whose mode is undetermined gets none of these rules and is reported as V18.

| Setting | Value | Default | Meaning | Rule id |
| --- | --- | --- | --- | --- |
| `incoming.min`, `incoming.max` | Limit | [Per type](#default-flow-limits) | Number of flows into the element. | V21 |
| `outgoing.min`, `outgoing.max` | Limit | [Per type](#default-flow-limits) | Number of flows out of the element. | V22 |
| `incoming.allowedTypes` | Array of types | All types | Only these types may send a flow to the element. `[]` allows none. | V24 |
| `incoming.blockedTypes` | Array of types | `[]` | These types may not send a flow to the element. | V24 |
| `outgoing.allowedTypes` | Array of types | All types, except for `eventBasedGateway` | The element may send a flow only to these types. `[]` allows none. | V24 |
| `outgoing.blockedTypes` | Array of types | `[]` | The element may not send a flow to these types. | V24 |
| `nameRequired` | Boolean | `false` | The element needs a name. Whitespace alone counts as empty. | V23 |

- By default `eventBasedGateway` may send flows only to `timerEvent`, `scheduleEvent` and `messageEvent`. Setting its `outgoing.allowedTypes` replaces that list.
- A type listed in both `allowedTypes` and `blockedTypes` is blocked.
- `allowedTypes` and `blockedTypes` name the type at the other end, without a fork or join mode.
- The error goes on the element whose rule is broken. When the source's `outgoing` rule and the target's `incoming` rule both forbid a flow, both elements get an error.
- Rules apply to elements at the top level and inside sub-processes. For a `subProcess`, `incoming` and `outgoing` refer to the flows attached to the frame itself.

#### Default flow limits

| Type | Incoming | Outgoing |
| --- | --- | --- |
| `startEvent` | Exactly 0, fixed | 0 to 1 |
| `endEvent` | 0 or more | Exactly 0, fixed |
| `exclusiveGateway` | 0 or more | Exactly 2 |
| `eventBasedGateway` | 0 or more | At least 2 |
| `parallelGateway.fork`, `inclusiveGateway.fork` | 0 or more | At least 2, built-in minimum |
| `parallelGateway.join`, `inclusiveGateway.join` | At least 2, built-in minimum | Exactly 1, fixed |
| All other types | 0 or more | 0 or more |

- **Fixed** limits cannot change. The configuration may repeat the same value, and any other value, including `"max": null`, is rejected.
- A **built-in minimum** can be raised but not lowered. A `max` can be added.
- All other defaults can be loosened or tightened. For example, `exclusiveGateway: { outgoing: { max: null } }` allows any number of branches from 2 up.

#### Rules for the workflow (`workflow`)

| Setting | Value | Default | Meaning | Error on | Rule id |
| --- | --- | --- | --- | --- | --- |
| `count.<type>` | `{ min, max, scope }` | No limit | Number of elements of that type in the workflow. | Workflow | V25 |
| `count.<type>.scope` | `"top"` or `"all"` | `"top"` | `"top"` counts top-level elements only. `"all"` also counts elements inside sub-processes. | | |
| `subProcessCount.<type>` | `{ min, max }` | No limit, except for start and end events | Number of elements of that type inside each sub-process. | The sub-process | V26 |
| `maxElements` | Whole number or `null` | `null` | Most elements in the workflow, including sub-process frames and everything inside them. Flows are not counted. | Workflow | V27 |
| `reachableFromStart` | Boolean | `false` | Every element must be reachable from a Start Event. | Each unreachable element | V28 |
| `reachesEnd` | Boolean | `false` | Every element must have a path to an End Event. | Each element without a path | V29 |
| `allowLoops` | Boolean | `true` | When `false`, flows may not form a loop. | Each element in a loop | V30 |
| `nameRequired` | Boolean | `false` | The workflow needs a name. Whitespace alone counts as empty. | Workflow | V31 |

- `count` and `subProcessCount` count forks and joins of the same gateway type together. A `min` is checked even when the workflow has no elements of that type.
- Inside each sub-process, `subProcessCount.startEvent` is fixed at exactly 1, and `subProcessCount.endEvent` has a built-in minimum of 1.
- `reachableFromStart`, `reachesEnd` and `allowLoops` check the top level and the inside of each sub-process separately. A sub-process frame counts as one element of the top level.
- With `reachableFromStart` on and no Start Event present, every element is invalid. The same holds for `reachesEnd` without an End Event. Pair these with a `count` minimum to also get a clear workflow error.

#### Example configuration

```json
{
  "types": {
    "startEvent": { "outgoing": { "min": 1 } },
    "endEvent": { "incoming": { "min": 1 } },
    "userTask": {
      "incoming": { "min": 1 },
      "outgoing": { "min": 1, "max": 1, "blockedTypes": ["userTask"] },
      "nameRequired": true
    },
    "serviceTask": {
      "incoming": { "min": 1, "allowedTypes": ["startEvent", "userTask", "exclusiveGateway", "parallelGateway"] },
      "outgoing": { "max": 1 },
      "nameRequired": true
    },
    "exclusiveGateway": { "outgoing": { "min": 2, "max": 5 } },
    "parallelGateway": {
      "fork": { "incoming": { "min": 1, "max": 1 }, "outgoing": { "max": 6 } },
      "join": { "incoming": { "max": 6 } }
    },
    "inclusiveGateway": { "fork": { "outgoing": { "min": 3 } } }
  },
  "workflow": {
    "count": {
      "startEvent": { "min": 1, "max": 1 },
      "endEvent": { "min": 1 },
      "userTask": { "max": 20, "scope": "all" }
    },
    "subProcessCount": { "endEvent": { "max": 3 }, "callActivity": { "max": 0 } },
    "maxElements": 100,
    "reachableFromStart": true,
    "reachesEnd": true,
    "allowLoops": false,
    "nameRequired": true
  }
}
```

#### Built-in rules

These rules cannot be turned off. Where one sets a minimum, the configuration can only make it stricter.

| Id | Rule |
| --- | --- |
| V1, V3 | No flows into a Start Event or out of an End Event |
| V5 | Unique ids |
| V7 | An inclusive fork has exactly one default flow |
| V9, V10 | A sub-process has exactly one Start Event and at least one End Event |
| V11, V12 | `hostRef` exists in the palette and matches the type |
| V13, V14 | An Exclusive Gateway has exactly one default flow, and each other flow has a condition |
| V15 | A fork has at least two outgoing flows |
| V16, V17 | A join has at least two incoming flows and exactly one outgoing flow |
| V18 | A gateway's mode is known |
| V19, V20 | No imported self-loops or flows across a sub-process boundary |

Rule ids reach the host as `ruleId`. The editor shows users only the message. Errors set by the host have the id `host`. Some configured limits report another id:

- V2 and V4 when the Start Event and Exclusive Gateway outgoing limits are left at their defaults.
- V15 and V16 when a fork or join falls below its minimum, including a raised one.
- V10 when a sub-process has no End Event. Other breaches of its `endEvent` limit report V26.

#### Default flows and conditions

Users set a default flow on the canvas: hovering over or selecting a flow out of an Exclusive Gateway or an inclusive fork shows **Set default**, and selecting the gateway shows it on all of its flows. The change is one undo step and publishes `connection.propertiesChanged`. In `host` form mode, give users a way to set conditions with `updateConnection`. Otherwise they cannot make a new Exclusive Gateway valid.

#### Gateway modes

Parallel and inclusive gateways are a `fork` or a `join`. The mode is the `gatewayMode` property, saved as `gatewayDirection` (`Diverging` or `Converging`). Change it with `updateElement(id, { properties: { gatewayMode: 'join' } })`. For imported gateways without a mode, the editor infers one from the flows and does not write it back. `ElementSnapshot.gatewayMode` holds the effective mode, or `null` when it is undetermined.

#### Change notifications

`subscribeToChanges` delivers each change once, with all of its events and the validation state after it. Use it when the host handles events asynchronously.

```ts
const stop = editor.subscribeToChanges(({ transactionId, cause, events, validation }) => {
  events.forEach(apply);
  deployButton.disabled = !validation.workflow.valid;
  for (const [id, state] of Object.entries(validation.elements)) show(id, state);
});

// validation = { full, workflow: ValidationState, elements: Record<id, ValidationState> }
// ValidationState = { valid, errors: [{ ruleId, message, source: 'editor' | 'host', field? }] }
```

- `workflow.valid` is true only when neither the workflow nor any element has errors. `workflow.errors` lists the errors that belong to no element.
- `elements` holds the elements the events refer to, both ends of affected flows, and any other element whose state changed. Drop removed elements yourself. After `newDiagram` or `importDiagram`, `full` is true and every element is included.
- Changes to host errors or the configuration, and palette changes that affect validation, arrive with an empty `events` list. Setting the same errors again sends nothing.
- `getValidationState()` returns the full state at any time, for example right after subscribing.
- `subscribe` keeps working and receives the same events one by one.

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

There is no single application configuration file prop. The theme is still owned by the editor.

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

## License

This project is licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).
