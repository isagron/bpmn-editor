# Epic: Canvas Events

Status: Draft
Source: `fsd/epic-events.md` (stories 1 to 3), with the clarification answers recorded in section 6.

---

## 1. Overview

The editor is hosted inside another application. It publishes an event for every committed structural change on the canvas. The host application can register for those events and apply its own actions when they arrive. The editor delivers the event. It does not know what the host does with it.

Components inside the editor send events to one message bus. Subscribers register there, by event type. The host uses that same bus.

Four stories:

1. The current session keeps a log of canvas events. Each entry carries the full detail of the change.
2. The user chooses, from the UI, which event types are written to that log.
3. A single message bus is the only place that receives events and accepts subscriptions.
4. The host application can register, per event type, and run its own actions. Registration is optional.

Palette changes are out of this epic. Edits that only change names, properties, conditions, or process metadata are also out of this epic.

Constraints carried over from the project:

- `src/model/` and `src/bpmn/` remain free of React and UI concepts.
- The bus itself is free of React. The editor publishes into it. The log, the console subscriber, and the host register on it.
- Everything runs in the browser. There is no backend. The host may call its own backend from a handler. The editor does not.

---

## 2. Glossary

| Term | Meaning |
| --- | --- |
| Canvas event | A committed structural change to the diagram: an element added, removed, or moved, an element reparented, a connection added or removed, or the whole diagram replaced. |
| Message bus | The single in-browser pub/sub object. Publishers do not know who is listening. |
| Subscriber | A function registered on the bus for one event type, or for every type. |
| Host | The application that embeds `BpmnEditor` and owns the surrounding product behavior. |
| Host action | Work the host runs in its own code when an event arrives. Examples: update the host's model, enable a control, call the host's API. The editor does not perform it. |
| Event log | The list of canvas events from the current browser session that passed the log filter. |
| Log filter | The set of event types the user has chosen to record in the event log. It does not affect the host. |
| Transaction | One user action that produces one or more canvas events. Events from the same action share a transaction id. |
| Cause | Why the change happened: a direct edit, undo, redo, a new diagram, or an import. |

---

## 3. Current Baseline

- Diagram edits go through `history.push`, `history.replace`, and `history.reset` in `src/editor/BpmnEditor.tsx`. Nothing publishes those edits.
- The editor is mounted as `<BpmnEditor />`. The only host prop today is `paletteConfig`.
- Moves are applied on every pointer tick via `onNodesChange`, then committed in `onNodeDragStop`.
- Deleting an element also deletes its connections. Deleting an inline sub-process also deletes its children.
- Dropping an element on a frame changes that element's parent.
- Inserting an element on a connection removes that connection and adds the element plus two new connections.
- Adding an inline sub-process also adds its default start and end events.
- The properties panel edits element name, id, and properties, and connection name, id, condition, and default flag. Process metadata can change. None of these are canvas events in this epic.
- Resizing an inline sub-process updates its size. A resize publishes nothing in this epic.
- An existing connection cannot be dragged onto a new source or target. That interaction does not exist, and this epic does not add it or an event for it.
- New diagram and Import XML replace the whole diagram through `history.reset`, which clears undo history.
- Undo and redo restore a previous snapshot. They do not describe the difference as separate add and remove operations today.

---

## 4. Functional Requirements

### Story 1: Event log

**Requirement.** Every canvas event published during the current session is recorded, with the full detail of the change.

**Rules**

- R1.1 The log lives in memory for the browser tab. Refreshing the page clears it. It is not written to `localStorage` and it is not part of the BPMN file.
- R1.2 Each log entry is the event envelope from R3.2, including the typed detail for that event type (section 5). A reader can tell what changed without looking at the canvas again.
- R1.3 Entries stay in the order they were published.
- R1.4 The log is a panel opened from the toolbar. Each entry shows the event type, the time, the cause, and a short summary (element or connection id and name). The full detail is available on the entry.
- R1.5 The panel can clear the log. Clearing removes the entries. It does not change the diagram, the log filter, or who is subscribed.
- R1.6 The log records events that pass the Story 2 filter. The host still receives a type the log is hiding (Story 4).

**Acceptance criteria**

- AC1.1 Adding an element appends an `element.added` entry that includes that element's id, type, name, position, size, parent, and properties.
- AC1.2 Deleting an element appends `element.removed` for the element and `connection.removed` for each connection that was deleted with it. The entries share one transaction id.
- AC1.3 Refreshing the page starts from an empty log.
- AC1.4 Renaming an element, editing a duration, editing a flow condition, resizing a frame, and exporting XML add nothing to the log.

---

### Story 2: Event log configuration

**Requirement.** The user can choose which event types are written to the log. The choice is made in the event log panel. It does not decide what the host receives.

**Rules**

- R2.1 The panel lists every event type in section 5. Each type can be on or off.
- R2.2 All types start on.
- R2.3 Turning a type off stops new log entries of that type, and the console subscriber stops printing it. Entries already in the log stay until the user clears the log or the session ends.
- R2.4 The choice is remembered in the browser and restored on the next visit. The storage key is `bpmn-editor-event-filter`.
- R2.5 The filter is applied when appending to the log and when calling the console subscriber. The bus still delivers every canvas event to host handlers registered in Story 4.
- R2.6 The same panel has a **Console** master switch, default on. When it is off, the console subscriber writes nothing, including types that are still recorded in the on-screen log. Host handlers and the session log are unchanged. The switch is stored with the type filter.

**Acceptance criteria**

- AC2.1 Turning off `element.moved` and then dragging an element adds no move entry and prints nothing for that drag. A host handler registered for `element.moved` still runs.
- AC2.2 Turning `element.moved` back on records the next drag.
- AC2.3 Reloading the page keeps the same on and off choices and starts with an empty log.
- AC2.4 With every type on, adding an element updates the log, the console, and any host handler registered for `element.added`.

---

### Story 3: Event registration and subscription

**Requirement.** Canvas changes are published to one message bus. A subscriber registers for one event type, or for all types, in that one place. The host registers on this bus (Story 4). It does not get a second channel.

**Rules**

- R3.1 There is a single bus for the editor instance. Components do not keep their own listener lists.
- R3.2 Every event uses the same envelope:

  | Field | Meaning |
  | --- | --- |
  | `id` | Unique id of this event instance. |
  | `type` | One of the types in section 5. |
  | `timestamp` | ISO 8601 time when the event was published. |
  | `cause` | `edit`, `undo`, `redo`, `new`, or `import`. |
  | `transactionId` | Groups the events that came from one user action. |
  | `detail` | The typed payload for `type`. |

- R3.3 `subscribe(type, handler)` registers a handler for one type. `subscribe('*', handler)` registers a handler for every type. Both return an unsubscribe function. Unsubscribing removes that handler and no other.
- R3.4 A handler that throws does not stop the remaining handlers for that event.
- R3.5 The bus does not import React.
- R3.6 The console subscriber registers for every type and writes each event that passes the log filter to the browser console. It is the reference subscriber used to see that the bus is live. It does not replace the event log, and it is not the host API.
- R3.7 Events are published after the diagram change has been applied. A subscriber that reads the diagram sees the new state.
- R3.8 Publication happens on the committed change. Pointer moves during a drag, and `history.replace` calls made while the pointer is down, publish nothing.
- R3.9 A rejected connection publishes nothing. The canvas did not change.
- R3.10 Direct edits use `cause: 'edit'`. Undo uses `cause: 'undo'`. Redo uses `cause: 'redo'`. The event types are the same ones a direct edit would publish for that difference. Adding an element and then undoing it publishes `element.added` and then `element.removed`.
- R3.11 Undo and redo compute the difference between the two snapshots and publish only the catalog types that differ. A snapshot difference that is only a name, a property, a size, a condition, a default flag, or process metadata publishes nothing.

**Acceptance criteria**

- AC3.1 A subscriber registered for `connection.added` is called when a connection is created, and is not called when an element is added.
- AC3.2 A subscriber registered for `*` is called for every published type.
- AC3.3 After unsubscribe, that handler is not called again.
- AC3.4 With all types enabled, the console shows one line per published event.
- AC3.5 Two handlers for the same type both run. If the first throws, the second still runs.
- AC3.6 Undoing an added element publishes `element.removed` with `cause: 'undo'`. Redoing it publishes `element.added` with `cause: 'redo'`.
- AC3.7 Undoing a rename publishes nothing.

---

### Story 4: Host registration

**Requirement.** A host application that embeds the editor can register for canvas events and apply its own actions when they arrive. Registration is optional and per event type. The editor's behavior does not depend on what the host does.

**Rules**

- R4.1 The host obtains a handle with a ref on `BpmnEditor`:

  ```ts
  interface BpmnEditorHandle {
    subscribe(
      type: CanvasEventType | '*',
      handler: (event: CanvasEvent) => void,
    ): () => void;
  }
  ```

  `subscribe` is the same operation as R3.3. The returned function unregisters that handler.
- R4.2 The host chooses the types it cares about. A handler registered for `element.added` runs for that type only. A handler registered for `*` runs for every type in section 5.
- R4.3 The handler runs in the host application, after the canvas change is already applied (R3.7). The host uses `event.detail` to apply its own action. The editor ignores the handler's return value. It does not call the host's backend and does not update the host's model.
- R4.4 The detail for each type (section 5) is enough for the host to apply the action without reading editor internals or the React tree. Element events carry the element id, type, name, position, size, properties, and parent. Connection events carry the connection id, name, source, target, condition, and default flag. `diagram.replaced` carries the diagram now on the canvas.
- R4.5 A handler that throws is reported and skipped (R3.4). The canvas change stays. Later handlers for that event still run.
- R4.6 The log filter does not apply to host handlers. Turning a type off in the log panel does not stop a host that registered for it.
- R4.7 If the host never calls `subscribe`, the editor publishes nothing toward the host. The log and the console subscriber still work.
- R4.8 When the host unmounts the editor, or calls the unsubscribe function, its handlers stop running. One host can register several handlers. Two hosts are not in scope. One editor instance has one handle.
- R4.9 The event types and the envelope are exported from the editor's public entry, next to `BpmnEditor`, so the host can name the types it registers for.

**Acceptance criteria**

- AC4.1 A host registered for `element.added` runs its handler when an element is added, and can read the new element's id, type, and name from the event. It does not run when a connection is added.
- AC4.2 A host registered for `connection.removed` runs when a connection is deleted on its own, and when a connection is deleted because its element was deleted.
- AC4.3 After the host calls the unsubscribe function, that handler does not run again.
- AC4.4 With `element.added` turned off in the log, the host handler for `element.added` still runs, and the log gains no entry.
- AC4.5 A host handler that throws leaves the new element on the canvas.
- AC4.6 An editor rendered with no host registration still adds, deletes, connects, and logs as in Stories 1 to 3.

---

## 5. Event Catalog

| # | Type | When it is published | Detail |
| --- | --- | --- | --- |
| 1 | `element.added` | An element is placed on the canvas (drop, command list, or insert on a connection). | The new element: id, type, name, position, size, properties, parent id if it has one. |
| 2 | `element.removed` | An element is deleted, or undo removes an element that a previous edit added. | The element as it was. |
| 3 | `connection.added` | A sequence flow is created. | The new connection: id, name, source, target, condition, default flag. |
| 4 | `connection.removed` | A sequence flow is deleted, including when its source or target element is deleted. | The connection as it was. |
| 5 | `element.moved` | An element is dropped in a new position. | Element id, previous position, next position. Position is the position stored on the element: relative to its parent when it has one, otherwise diagram coordinates. |
| 6 | `element.parentChanged` | An element is dropped into a frame, or leaves a frame, and the parent id changes. | Element id, previous parent id (or none), next parent id (or none). |
| 7 | `diagram.replaced` | New diagram, or a BPMN import, replaces the canvas. | `cause` is `new` or `import`. The detail is the diagram now on the canvas: process metadata, and each element and connection with the same fields as `element.added` and `connection.added`. |

**Rules for the catalog**

- R5.1 A drag publishes `element.moved` once, when the pointer is released, and only if the stored position changed. One event is published per element that moved, including children that moved because their frame moved.
- R5.2 If the drop also changes the element's parent, the same transaction includes `element.parentChanged`. It also includes `element.moved` when the stored position changed.
- R5.3 One action can publish several events. They share a `transactionId`. Examples for a direct edit:
  - Deleting an element: `element.removed`, then `connection.removed` for each of its flows. Deleting a frame also publishes `element.removed` for each child.
  - Inserting an element on a connection: `connection.removed`, `element.added`, `connection.added`, `connection.added`.
  - Adding an inline sub-process: `element.added` for the frame, the start event, and the end event.
- R5.4 Undo and redo publish the inverse difference with one new `transactionId` and `cause` set to `undo` or `redo`. Order for a computed difference: `connection.removed`, `element.removed`, `element.parentChanged`, `element.moved`, `element.added`, `connection.added`.
- R5.5 New diagram and Import publish one `diagram.replaced` event. They do not also publish `element.removed` or `element.added` for the elements that appeared or disappeared. Both actions clear undo history, so that replace is not itself undone.
- R5.6 The following canvas changes publish nothing:
  - selection, pan, zoom, fit-to-view, and hover
  - element name, id, type, or properties
  - connection name, id, condition, default flag, or waypoints
  - process id, name, executable flag, or target namespace
  - resizing a frame
  - opening validation, and export

---

## 6. Decisions Recorded

| ID | Decision | Source |
| --- | --- | --- |
| D1 | The editor is embedded in a host application. The host registers on the same bus, per event type, through a ref on `BpmnEditor`. Its handlers apply the host's own actions. | Host clarification |
| D2 | Undo and redo publish the same catalog events as a direct edit, with `cause` of `undo` or `redo`, describing the difference between the two snapshots. | Clarification |
| D3 | New diagram and Import publish one `diagram.replaced` event. | Clarification |
| D4 | Name, id, properties, flow condition, default flow, waypoints, and process metadata are not canvas events. | Clarification |
| D5 | The log filter controls the event log and the console subscriber. It does not control host handlers. A type hidden from the log is still delivered to the host that registered for it. The choice is stored in the browser. | Clarification, revised. The host depends on events to apply its own actions, so the log panel must not be able to silence it. |
| D6 | The log is a panel opened from the toolbar. The type checkboxes live in that panel. | Clarification |
| D7 | `connection.endpointsChanged` is not part of this epic. Rewiring a connection's source or target is not built here. | Clarification |
| D8 | The only extra structural event, beyond add, remove, connect, and move, is `element.parentChanged`. A frame resize publishes nothing. | Clarification |
| D9 | A move publishes once, when the gesture ends. | Locked with D8 so a drag cannot flood host handlers. |
| D10 | The canvas change is kept whether or not a host handler succeeds. The editor does not perform the host's action and does not roll the canvas back when a handler throws. | Host clarification |

---

## 7. Non-Functional Requirements

- NFR1 The bus and the event types live outside React, so a unit test can publish and subscribe without rendering the editor.
- NFR2 Publishing one event does not walk the whole diagram except to build that event's own detail. `diagram.replaced` is the exception: its detail is the diagram now on the canvas.
- NFR3 A drag of one element produces at most one `element.moved` for that element, plus one `element.moved` for each child that moved with a frame, and at most one `element.parentChanged` when the parent id changes.
- NFR4 The log keeps the latest 500 entries and drops the oldest.
- NFR5 The console subscriber can stay on in development. The log still works if it is removed.
- NFR6 `npm run build` and `npm test` pass. Tests cover the bus (subscribe, unsubscribe, a throwing handler), the log filter (a disabled type is omitted from the log and still delivered to a host handler), undo of an add, and at least one publish path for add, remove, connect, move, parent change, and diagram replace.

---

## 8. Out of Scope

- Palette events: adding a category or element, importing a palette, icon uploads.
- Selection, marquee select, pan, zoom, and fit-to-view.
- Hover, focus, and opening or closing panels other than the event log itself.
- Element name, id, type, and properties. Connection name, id, condition, default flag, and waypoints. Process metadata.
- Resizing an inline sub-process.
- Dragging a connection onto a new source or target.
- Running validation, and the validation result list.
- Export. It reads the diagram and does not change it.
- BPMN runtime events (a timer firing, a message arriving). This epic is about editing the diagram.
- The editor calling a server, or sharing events across users. The host may do that inside its own handler.
- The editor performing the host's business action, or letting the host approve or undo a canvas change.
- Replaying the log to rebuild a diagram.

---

## 9. Suggested Delivery Order

1. Story 3. The bus, the envelope, subscribe and unsubscribe, and the console subscriber. Unit tests do not need the canvas.
2. Publish the catalog in section 5 from the existing editor actions, including undo, redo, new, and import.
3. Story 4. The `BpmnEditor` ref, so a host can register per type and run its own handlers. Export the event types from the public entry.
4. Story 1. The session log panel, opened from the toolbar.
5. Story 2. The type checkboxes in that panel, stored under `bpmn-editor-event-filter`. They affect the log and the console subscriber, and they leave host handlers alone.
