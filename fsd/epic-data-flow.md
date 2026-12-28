# Epic: Data Flow Between Editor and Host

Status: Draft
Source: design discussion of 28 Dec 2026. Decisions are recorded in section 7.
Builds on: `fsd/done/epic-events-requirements.md` (canvas events). Section 8 lists what this epic changes in that document.

---

## 1. Overview

The editor is embedded in a host application. The editor owns the diagram: elements, connections, and the standard BPMN data that controls the flow. The host owns what each task means: its business data, its form, and what it does at runtime. BPMN cares that a task is activated. It does not care what the task does.

This epic defines how the two sides stay connected:

1. The host declares palette elements with its own identifier, `hostRef`. Several elements can share one BPMN type and still be told apart.
2. The editor publishes events that carry the element instance id, the BPMN type, the `hostRef`, and the standard BPMN properties.
3. The host keeps its own data per element, keyed by the element id.
4. Element and connection ids can change. The host is told, so it can re-key its data.
5. Property changes publish events with the old and new value.
6. Selection changes publish an event, so the host can show the form for the selected element.
7. The editor runs in one of two form modes. In `schema` mode the editor shows the properties panel. In `host` mode the panel is off and the host edits data through commands.
8. Undo and redo follow one timeline that both sides write to. The editor owns the timeline. The host records its own changes in it.
9. Keyboard shortcuts work only while focus is inside the editor.

Constraints carried over from the project:

- `src/model/` and `src/bpmn/` remain free of React and UI concepts.
- The event bus remains free of React.
- Everything runs in the browser. The editor does not call a server.

---

## 2. Glossary

| Term | Meaning |
| --- | --- |
| Host | The application that embeds `BpmnEditor`. |
| `hostRef` | The host's identifier for a palette element, for example `payments.charge.v2`. It tells the host what an element represents. The editor stores it and returns it. It never interprets it. |
| Element id | The id of one element instance on the canvas, for example `ServiceTask_1`. It is the BPMN `id` attribute. The host keys its data by this id. |
| BPMN type | The BPMN element, for example `bpmn:ServiceTask`. It is fixed by the palette element. |
| Standard properties | Data defined by BPMN that affects the flow: name, timer duration, timer date, message name, called element, flow condition, default flow. |
| Host data | Data the host keeps per element: its business fields and its form values. The editor does not hold it in `host` mode. |
| Form mode | `schema`: the editor shows the properties panel. `host`: the panel is off and the host owns all forms. |
| Command | A method on the editor handle that changes the diagram, called by the host. |
| History entry | One undo step. It can hold an editor change, host changes, or both. |
| Host entry | A host change recorded in the editor's history through `recordChange`. It carries the host data before and after the change. |
| Commit | The moment an edit becomes one change: it publishes its event and becomes one history entry. |

---

## 3. Current Baseline

- `PaletteElement` in `src/palette/schema.ts` has `id`, `label`, `bpmnType`, `eventDefinition`, `icon`, `color`, and `defaultName`. It has no host identifier.
- Dragging from the palette passes only the node type, default name, and color (`src/editor/Palette.tsx`). The palette element's identity is lost on drop. Two palette elements that both map to `bpmn:ServiceTask` cannot be told apart on the canvas.
- `ElementSnapshot` in event details has `id`, `type`, `name`, `position`, `size`, `properties`, and `parentId`. It has no BPMN type name and no host identifier.
- BPMN export writes service tasks with `id` and `name` only. Nothing host-specific is written or read.
- The properties panel calls its update function on every keystroke. Each keystroke is one undo step.
- Changing an element id updates connection sources and targets. It does not update the `parentId` of children inside a sub-process, so renaming a sub-process id leaves its children pointing at the old id.
- Id changes, property changes, and selection publish no events. The canvas events epic excluded them (D4, R5.6).
- The canvas event diff treats an id change as silent. A test asserts this.
- The properties panel lets the user change a task's BPMN type (service, user, script, and so on).
- Selection state holds one element id and one connection id.
- Undo history holds editor snapshots only, at most 50 steps.
- Keyboard shortcuts (Cmd/Ctrl+K, Z, Shift+Z, Y) are registered on `window`. They fire anywhere on the page except inside `input` and `textarea`.
- `BpmnEditorHandle` has `subscribe` only. The host can listen but cannot act.

---

## 4. Functional Requirements

### Story 1: Host identity on palette elements

**Requirement.** The host declares each palette element with its editor identifier, BPMN type, category, `hostRef`, and icon. An element dropped from that palette entry keeps the `hostRef` for its whole life: on the canvas, in events, in the BPMN file, and after import.

**Rules**

- R1.1 `PaletteElement` gains an optional `hostRef: string`. Category is the folder the element sits in. The editor identifier is the existing `id`.
- R1.2 `hostRef` is unique across the palette. Palette validation rejects a palette that uses the same `hostRef` twice, like it rejects duplicate ids today.
- R1.3 Plain BPMN entries (start event, end event, gateways, and so on) may omit `hostRef`.
- R1.4 The palette element `id` stays internal to the editor. It does not appear in events or in the BPMN file.
- R1.5 Dropping an element, adding it from the command list, and inserting it on a connection store the palette element's `hostRef` on the new element.
- R1.6 Every element snapshot in an event detail includes:
  - `id`: the element id
  - `bpmnType`: the BPMN element name, for example `bpmn:ServiceTask`
  - `hostRef`: the host identifier, or `null` when the element has none
  - the existing fields: `type`, `name`, `position`, `size`, `properties`, `parentId`
- R1.7 The BPMN type of an element that has a `hostRef` is locked. The properties panel does not offer the BPMN type selector for it, and `updateElement` rejects a type change (R5.10).
- R1.8 Export writes `hostRef` as an attribute in the editor's extension namespace on the BPMN element:

  ```xml
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                    xmlns:bpe="https://bpmn-editor.dev/schema/1.0">
    <bpmn:serviceTask id="ServiceTask_1" name="Charge card" bpe:hostRef="payments.charge.v2" />
  </bpmn:definitions>
  ```

  The namespace URI and prefix are fixed by the editor and documented in the README. Elements without a `hostRef` get no attribute. Other BPMN tools ignore the attribute and keep the file valid.
- R1.9 Import reads `bpe:hostRef` and stores it on the element. The editor resolves it against the current palette to show that entry's icon, color, and label.
- R1.10 If an imported `hostRef` is not in the current palette, the element keeps the `hostRef`, is shown with the default look for its BPMN type, and the validation panel lists a warning. Export writes the `hostRef` back unchanged. The editor never drops a `hostRef` silently.
- R1.11 If the file's BPMN type differs from the palette entry's `bpmnType` for that `hostRef`, the element keeps the file's type and the validation panel lists a warning.
- R1.12 An element in an imported file without `bpe:hostRef` is a plain BPMN element.

**Acceptance criteria**

- AC1.1 Two palette elements, Charge Card (`payments.charge.v2`) and Refund (`payments.refund.v1`), both `bpmn:ServiceTask`. Dropping each publishes `element.added` with `bpmnType: "bpmn:ServiceTask"` and the matching `hostRef`.
- AC1.2 Exporting, then importing the file, gives the same `hostRef` on each element. `diagram.replaced` lists both with their `hostRef`.
- AC1.3 A palette with two entries using `hostRef: "x"` is rejected by palette validation.
- AC1.4 Importing a file whose `hostRef` is not in the palette keeps the element, shows a validation warning, and writes the same `hostRef` on export.
- AC1.5 The BPMN type selector is not shown for an element with a `hostRef`.
- AC1.6 Dropping a start event publishes `element.added` with `hostRef: null`.

---

### Story 2: Element and connection id changes

**Requirement.** The user and the host can change an element id or a connection id. The change publishes an event with the old and new id, so the host can re-key its data.

**Rules**

- R2.1 New event types `element.idChanged` and `connection.idChanged`. Detail: `{ oldId, newId }`. `element.idChanged` also carries `hostRef`.
- R2.2 A new id must be non-empty, a valid XML id (letters, digits, `_`, `-`, `.`, starting with a letter or `_`), and unique across all elements, connections, and the process. An invalid id is not committed and publishes nothing.
- R2.3 An id edit in the properties panel commits by the rules of Story 3 (R3.6 to R3.9). Intermediate values while typing publish nothing.
- R2.4 References to the old id are updated in the same change, and are not published as separate events:
  - connection `sourceId` and `targetId`
  - `parentId` of every child inside a sub-process (this fixes the current baseline bug)
  - a gateway's default flow, when a connection id changes
- R2.5 Undo of an id change publishes the reverse change (`oldId` and `newId` swapped) with `cause: "undo"`. Redo publishes it again with `cause: "redo"`.
- R2.6 The canvas event diff detects an id change by its existing pairing (same type, position, and parent) and publishes `element.idChanged` instead of treating it as silent. The test that asserts a silent rename is replaced.
- R2.7 A changed id is the new key everywhere: in later events, in commands, and in the BPMN file.

**Acceptance criteria**

- AC2.1 Changing `ServiceTask_1` to `ChargeCard` publishes one `element.idChanged` with `oldId: "ServiceTask_1"`, `newId: "ChargeCard"`, and the element's `hostRef`.
- AC2.2 Typing a new id character by character publishes one event, after the commit.
- AC2.3 Typing an id that already exists publishes nothing, and the panel shows the error.
- AC2.4 Renaming a sub-process id keeps its children inside it. They are still inside after export and import.
- AC2.5 Undo after AC2.1 publishes `element.idChanged` from `ChargeCard` to `ServiceTask_1` with `cause: "undo"`.

---

### Story 3: Property change events

**Requirement.** A committed change to an element, connection, or process property publishes an event that lists each changed field with its old and new value.

**Rules**

- R3.1 New event types:

  | Type | Published when | Detail |
  | --- | --- | --- |
  | `element.propertiesChanged` | Element name, a standard property, or the BPMN type (elements without a `hostRef`) is committed. | `elementId`, `hostRef`, `changes` |
  | `connection.propertiesChanged` | Connection name, condition, or default flag is committed. | `connectionId`, `changes` |
  | `process.propertiesChanged` | Process id, name, executable flag, or target namespace is committed. | `changes` |

- R3.2 `changes` is a list of `{ key, oldValue, newValue }`. Keys are `name`, `type`, `conditionExpression`, `isDefault`, the process field names, or the property names stored in `properties` (for example `duration`, `dateTime`, `messageName`, `calledElement`).
- R3.3 Only fields that actually changed are listed. A commit where nothing differs publishes nothing.
- R3.4 Setting a connection as the default flow also clears the flag on the gateway's previous default. That is one change: one `connection.propertiesChanged` per connection whose flag changed, in one transaction.
- R3.5 Undo and redo publish the reverse and forward property changes with `cause` set to `undo` or `redo`.

**Committing an edit**

- R3.6 A text edit in the properties panel commits after 500 ms without typing in that field. The commit is one event and one history entry.
- R3.7 `oldValue` is the value before typing started. `newValue` is the value at commit.
- R3.8 A pending edit commits immediately when the field loses focus, the selection changes, the user undoes or redoes, a command runs, the diagram is exported, or the editor unmounts. Its event is published before the event of the action that forced the commit.
- R3.9 Non-text controls (switch, select, date picker) commit at once.
- R3.10 A value that fails validation (for example an invalid id) is not committed.

**Acceptance criteria**

- AC3.1 Typing `Charge card` into the name field publishes one `element.propertiesChanged` with `changes: [{ key: "name", oldValue: "Service Task", newValue: "Charge card" }]`.
- AC3.2 Changing a timer duration from `PT5M` to `PT10M` publishes one event with key `duration`.
- AC3.3 Typing a name and clicking another element within 500 ms publishes `element.propertiesChanged` for the first element, then `selection.changed`.
- AC3.4 Typing a name, then pressing undo once, restores the name before typing started.
- AC3.5 Marking a flow as default publishes `connection.propertiesChanged` for it, and for the previous default if there was one, with one transaction id.

---

### Story 4: Selection event

**Requirement.** Every change to the set of selected elements and connections publishes `selection.changed`. The host uses it to show or close its form.

**Rules**

- R4.1 Detail:

  ```ts
  {
    elementIds: string[];
    connectionIds: string[];
    previous: { elementIds: string[]; connectionIds: string[] };
  }
  ```

- R4.2 It is published when the selected set changes: click, shift-click, marquee selection, clicking empty canvas (both lists empty), deleting a selected item, undo or redo removing a selected item, new diagram, import, and the `select` command.
- R4.3 It is not published when the set stays the same, for example clicking an already selected element.
- R4.4 Selection is not an edit. It does not create a history entry, and undo does not restore a previous selection.
- R4.5 `cause` is `edit` for user selection, `host` for the `select` command, and the cause of the action that removed the item (for example `undo`) otherwise.
- R4.6 When an action changes both the diagram and the selection, the diagram events are published first, then `selection.changed`, in the same transaction.
- R4.7 Selection state supports several elements and connections at once. The properties panel shows a single element or connection only when exactly one item is selected.

**Acceptance criteria**

- AC4.1 Clicking an element publishes `selection.changed` with that element id.
- AC4.2 Clicking empty canvas publishes `selection.changed` with empty lists.
- AC4.3 Deleting the selected element publishes `element.removed`, then `selection.changed` with empty lists.
- AC4.4 Marquee-selecting two elements and a connection publishes one event with all three ids.

---

### Story 5: Form modes and host commands

**Requirement.** The host chooses who edits element data. In `schema` mode the editor shows its properties panel. In `host` mode the panel is off, and the host edits standard properties, ids, and selection through commands on the editor handle.

**Rules**

- R5.1 New prop `formMode?: 'schema' | 'host'`, default `schema`.
- R5.2 In `schema` mode the editor shows the properties panel with standard properties, as today. Payload forms generated from a JSON schema are defined in `fsd/epic-element-payload.md`. In that mode the editor holds the payload and publishes it in events.
- R5.3 In `host` mode the properties panel is not rendered. The editor holds standard BPMN properties only. The host holds all host data.
- R5.4 Commands are available in both modes:

  ```ts
  interface BpmnEditorHandle {
    subscribe(type: CanvasEventType | '*', handler: CanvasEventHandler): () => void;

    // read
    getElement(id: string): ElementSnapshot | null;
    getConnection(id: string): ConnectionSnapshot | null;
    getDiagram(): DiagramSnapshot;
    getSelection(): { elementIds: string[]; connectionIds: string[] };

    // write
    updateElement(id: string, patch: { id?: string; name?: string; type?: BpmnNodeType; properties?: Record<string, unknown> }): CommandResult;
    updateConnection(id: string, patch: { id?: string; name?: string; conditionExpression?: string; isDefault?: boolean }): CommandResult;
    updateProcess(patch: { id?: string; name?: string; isExecutable?: boolean; targetNamespace?: string }): CommandResult;
    select(ids: { elementIds?: string[]; connectionIds?: string[] }): CommandResult;

    // history (Story 6)
    recordChange(entry: HostHistoryEntry): CommandResult;
    transaction(fn: () => void): void;
    undo(): void;
    redo(): void;
    canUndo(): boolean;
    canRedo(): boolean;
  }

  type CommandResult =
    | { ok: true }
    | { ok: false; error: { code: CommandErrorCode; message: string } };
  ```

  `DiagramSnapshot` has the same shape as the `diagram.replaced` detail.
- R5.5 A write command commits at once: one command is one history entry, unless it runs inside `transaction` (R6.6). Commands do not wait 500 ms. The host debounces its own form input.
- R5.6 A write command publishes the same events as the matching edit in the editor UI (Stories 2 to 4), with `cause: "host"`. The host can use the cause to ignore echoes of its own commands.
- R5.7 `properties` in `updateElement` is merged into the existing properties. A key set to `undefined` is removed.
- R5.8 A command that changes nothing returns `{ ok: true }` and publishes nothing.
- R5.9 Read commands return copies. Changing a returned object does not change the diagram.
- R5.10 Error codes:

  | Code | When |
  | --- | --- |
  | `not_found` | No element or connection with that id. |
  | `duplicate_id` | The new id is already used. |
  | `invalid_id` | The new id is empty or not a valid XML id. |
  | `type_locked` | `type` change on an element with a `hostRef`. |
  | `invalid_type` | `type` is not a task type, or the element is not a task. |
  | `invalid_property` | The property does not apply to this element's type. |
  | `not_cloneable` | `recordChange` data cannot be copied (R6.3). |

  A failed command changes nothing and publishes nothing.
- R5.11 A command called from inside an event handler runs after the current event has been delivered to all handlers. Its events are published after the current batch.

**Acceptance criteria**

- AC5.1 With `formMode="host"`, selecting an element shows no properties panel and publishes `selection.changed`.
- AC5.2 `updateElement("Timer_1", { properties: { duration: "PT10M" } })` updates the timer, publishes `element.propertiesChanged` with `cause: "host"`, and export writes `PT10M`.
- AC5.3 `updateElement("Missing", { name: "x" })` returns `{ ok: false, error: { code: "not_found" } }` and publishes nothing.
- AC5.4 `updateElement` with a `type` on an element that has a `hostRef` returns `type_locked`.
- AC5.5 `select({ elementIds: ["ServiceTask_1"] })` selects the element on the canvas and publishes `selection.changed` with `cause: "host"`.
- AC5.6 Undo after a host command reverts it.
- AC5.7 With `formMode="schema"`, the editor behaves as today, and commands still work.

---

### Story 6: One undo timeline for editor and host

**Requirement.** Undo and redo follow one chronological timeline that covers editor changes and host changes. The editor owns the timeline. The host records its changes in it, with the data before and after. On undo or redo the editor returns the state the host must apply.

**Rules**

- R6.1 A history entry holds the editor state change, a list of host entries, or both.
- R6.2 The host records a change:

  ```ts
  interface HostHistoryEntry {
    elementId?: string;   // the element the data belongs to, when there is one
    label: string;        // short description, for example "Edit amount"
    before: unknown;      // host data before the change
    after: unknown;       // host data after the change
  }
  ```

  The host records only the slice it changed, for one element, not its whole store.
- R6.3 The editor deep-copies `before` and `after` when they are recorded (structured clone). They must be plain data. Data that cannot be copied is rejected with `not_cloneable` and nothing is recorded.
- R6.4 `recordChange` adds one history entry and clears the redo stack, like any editor change. It publishes no canvas event.
- R6.5 Undo and redo always take the newest entry, whatever its source. A new change from either side clears the redo stack.
- R6.6 `transaction(fn)` groups every command and `recordChange` call made inside `fn` into one history entry with one `transactionId`. Nested calls join the outer transaction. If `fn` throws, changes already applied stay as that one entry, and the error is rethrown to the host.
- R6.7 When an undone or redone entry holds host entries, the editor publishes:

  ```ts
  type HistoryUndoEvent = { type: 'history.undo'; detail: { entries: HostHistoryEntryState[] } };
  type HistoryRedoEvent = { type: 'history.redo'; detail: { entries: HostHistoryEntryState[] } };

  interface HostHistoryEntryState {
    elementId?: string;
    label: string;
    state: unknown;   // `before` on undo, `after` on redo
  }
  ```

  On undo, entries are listed newest first. On redo, oldest first.
- R6.8 The host applies `state` as the new value ("set to this"). It does not compute an inverse. Applying the same state twice gives the same result.
- R6.9 Order within one undo of an entry that has both editor and host changes: `history.undo` first, then the canvas events. The host reverts its data while the element still exists, then sees it removed. Redo uses the reverse order: canvas events first, then `history.redo`. All events of one undo or redo share one `transactionId`.
- R6.10 Deleting an element needs no host entry. `element.removed` tells the host to keep the data aside (soft delete). Undoing the delete publishes `element.added` with `cause: "undo"` and the same id, and the host restores the data it kept.
- R6.11 New diagram and import clear the whole timeline, host entries included. `diagram.replaced` tells the host to start from scratch.
- R6.12 The history limit applies to the timeline as a whole (50 entries, the current limit). The oldest entry is dropped, with its host data.
- R6.13 A host that prefers to keep its own state store may put a reference instead of data in `before` and `after`, for example `{ ref: "h-42" }`. The editor treats it the same way. Keeping that store in step with the timeline is then the host's job.
- R6.14 `undo()` and `redo()` on the handle run the same operation as the toolbar buttons and the shortcuts.

**Acceptance criteria**

- AC6.1 The user drops Charge Card, the host records an amount change (100 to 250), and the user moves the element. Undo moves it back. A second undo publishes `history.undo` with `state: { amount: 100 }`. A third undo removes the element.
- AC6.2 After AC6.1, redo publishes `element.added`, then `history.redo` with `state: { amount: 250 }`, then `element.moved`, one per redo.
- AC6.3 After an undo, a new `recordChange` clears the redo stack.
- AC6.4 Within `transaction`, an `updateElement` name change and a `recordChange` are undone together: one undo publishes `history.undo`, then `element.propertiesChanged`, with one transaction id.
- AC6.5 Mutating the object passed to `recordChange` after the call does not change the state returned on undo.
- AC6.6 Import clears the timeline. `canUndo()` returns `false`.

---

### Story 7: Keyboard shortcuts scoped to the editor

**Requirement.** The editor's shortcuts act only while focus is inside the editor, so the host page keeps its own shortcuts.

**Rules**

- R7.1 Cmd/Ctrl+K, Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, and Cmd/Ctrl+Y run only when the event target is inside the editor's root element.
- R7.2 Inside the editor they do not run when the target is an `input`, `textarea`, `select`, or an element with `contenteditable`. The browser's own text undo applies there.
- R7.3 New prop `keyboardShortcuts?: boolean`, default `true`. When `false`, the editor registers no shortcuts. The host calls `undo()` and `redo()` itself.
- R7.4 When focus is in the host UI, the host decides whether Cmd/Ctrl+Z calls `undo()` on the editor. This keeps one timeline (Story 6).

**Acceptance criteria**

- AC7.1 With focus in a host text field outside the editor, Cmd/Ctrl+Z does not undo a canvas change.
- AC7.2 With focus on the canvas, Cmd/Ctrl+Z undoes the last entry.
- AC7.3 With `keyboardShortcuts={false}`, Cmd/Ctrl+K does not open the command list, and `handle.undo()` still works.

---

## 5. Event Catalog Additions

These types join the seven in the canvas events epic. The envelope is unchanged, except that `cause` gains the value `host`.

| # | Type | When it is published | Detail |
| --- | --- | --- | --- |
| 8 | `element.idChanged` | An element id change is committed. | `oldId`, `newId`, `hostRef` |
| 9 | `connection.idChanged` | A connection id change is committed. | `oldId`, `newId` |
| 10 | `element.propertiesChanged` | Name, standard property, or BPMN type is committed. | `elementId`, `hostRef`, `changes` |
| 11 | `connection.propertiesChanged` | Name, condition, or default flag is committed. | `connectionId`, `changes` |
| 12 | `process.propertiesChanged` | Process id, name, executable flag, or target namespace is committed. | `changes` |
| 13 | `selection.changed` | The selected set changes. | `elementIds`, `connectionIds`, `previous` |
| 14 | `history.undo` | Undo of an entry that holds host entries. | `entries` with `state` = `before` |
| 15 | `history.redo` | Redo of an entry that holds host entries. | `entries` with `state` = `after` |

Element snapshots in every detail gain `bpmnType` and `hostRef` (R1.6).

**Order for a computed difference (undo, redo):**

1. `history.undo` (undo only)
2. `element.idChanged`, `connection.idChanged`
3. `connection.removed`, `element.removed`
4. `element.parentChanged`, `element.moved`
5. `element.propertiesChanged`, `connection.propertiesChanged`, `process.propertiesChanged`
6. `element.added`, `connection.added`
7. `history.redo` (redo only)
8. `selection.changed`, when the selection changed

Id changes come first so every later event in the batch uses the new ids.

The event log panel and its type filter list the new types. All start on.

---

## 6. Host Responsibilities

These are documented in the README. The editor does not enforce them.

- Keep host data per element, keyed by element id.
- Re-key the data on `element.idChanged`.
- On `element.removed`, keep the data aside. On `element.added` with `cause: "undo"` or `"redo"` and a known id, restore it.
- On `diagram.replaced`, start from scratch for that diagram. Host data for an imported diagram comes from the host's own storage, keyed by diagram and element id. The BPMN file does not carry it in `host` mode.
- Use `hostRef` to choose the form and data schema for an element.
- Record each committed host data change with `recordChange`, debounced, and apply `state` from `history.undo` and `history.redo`.
- Ignore events with `cause: "host"` when they only echo the host's own command.
- Do not change a `hostRef` once diagrams use it. Version inside the value instead (`payments.charge.v2`).

---

## 7. Decisions Recorded

| ID | Decision |
| --- | --- |
| D1 | The host identifies what an element represents with `hostRef`. No separate editor type key is added. The palette element `id` stays internal. |
| D2 | `hostRef` is stored in the BPMN file as an attribute in the editor's namespace, so export and import keep it. |
| D3 | BPMN data is flow data. Host data is business data. The editor holds BPMN data. In `host` mode the host holds its own data. |
| D4 | Element and connection ids can change. Each change publishes an id-change event with the old and new id. |
| D5 | Property changes publish events with old and new values. |
| D6 | A text edit commits after 500 ms without typing, or earlier when forced (R3.8). The event and the undo step follow the commit. |
| D7 | Selection publishes `selection.changed` with the full selected set. It supports several elements and connections. |
| D8 | The BPMN type of an element with a `hostRef` is locked. |
| D9 | Import is a new diagram. The host rebuilds its state from `diagram.replaced`. |
| D10 | Two form modes. `schema`: the editor shows forms and holds the payload. `host`: the panel is off and the host owns forms and data. Choosing a mode is the host's decision. |
| D11 | In `host` mode the host edits standard BPMN properties through commands. Commands go into undo history and publish events with `cause: "host"`. |
| D12 | One undo timeline, owned by the editor. The host records changes with before and after data. The editor returns the state to apply on undo and redo. |
| D13 | The editor keeps copies of host data in history, so the host does not keep a history store. A host may pass references instead. |
| D14 | Keyboard shortcuts act only inside the editor and can be turned off. |

---

## 8. Changes to the Canvas Events Epic

This epic replaces these parts of `fsd/done/epic-events-requirements.md`:

- D4 and R5.6: name, id, properties, flow condition, default flow, process metadata, and selection now publish events (Stories 2 to 4). Waypoints, resize, pan, zoom, hover, validation, and export still publish nothing.
- R3.11: an undo or redo difference that changes an id, a name, or a property now publishes the matching events.
- AC1.4 and AC3.7: renaming an element and undoing a rename now publish `element.propertiesChanged`.
- R3.2: `cause` gains the value `host`.
- R4.1: `BpmnEditorHandle` gains the commands in R5.4.
- Section 8 (Out of Scope): selection, element and connection names, ids, properties, and process metadata move into scope.

---

## 9. Non-Functional Requirements

- NFR1 Command, history, and diff logic stay outside React, so they can be unit tested without rendering the editor.
- NFR2 A command returns its result synchronously. Its events are published after the change is applied.
- NFR3 Typing in one field for any length of time produces one event and one history entry per commit.
- NFR4 Host data in history is bounded by the 50-entry limit.
- NFR5 `npm run build` and `npm test` pass. Tests cover: `hostRef` on drop, export, and import; unknown `hostRef` on import; id change with sub-process children; property change old and new values; commit debounce and forced commit; selection events; each command and each error code; `recordChange`, `transaction`, and the undo and redo event order; keyboard scope.

---

## 10. Out of Scope

- Generating forms from a JSON schema, and storing the payload in the BPMN file. See `fsd/epic-element-payload.md`.
- Element inputs, outputs, and custom element actions (stories 2 and 3 of the payload epic).
- Copy, paste, and duplicate. The editor has none today. When added, they need a way to tell the host which element a copy came from.
- Host commands that add, delete, connect, or move elements.
- Restoring selection on undo.
- Changing the editor's extension namespace URI per host.
- More than one editor instance sharing one timeline.

---

## 11. Open Questions

| ID | Question | Proposed answer |
| --- | --- | --- |
| OQ1 | Should the host be notified when `canUndo` or `canRedo` changes, so it can enable its own undo button? | Add a `history.changed` event with `canUndo` and `canRedo`. |
| OQ2 | Should `process.propertiesChanged` be in this epic? | Yes. The process name is visible to the host and changes rarely. |
| OQ3 | What is the final namespace URI for `bpe:`? | Pick a stable URI before the first release. It is written into every exported file. |
| OQ4 | In `host` mode, can the user still change an element name somewhere in the editor UI? | No. All edits come from the host through commands. |

---

## 12. Suggested Delivery Order

1. Story 7. Scope the keyboard shortcuts. This is small and makes embedding safe.
2. Story 1. Add `hostRef` to the palette, the drop path, the event snapshots, export, and import.
3. Story 3, commit rules only (R3.6 to R3.10). Commit after 500 ms instead of on every keystroke. Fix the sub-process child `parentId` on id change.
4. Stories 2 and 3. Publish id and property change events, including from undo and redo.
5. Story 4. Multi-item selection state and `selection.changed`.
6. Story 5. `formMode`, read commands, then write commands.
7. Story 6. Host entries, `transaction`, and `history.undo` and `history.redo`.
