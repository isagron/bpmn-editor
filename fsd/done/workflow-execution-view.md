# Epic: Workflow execution view

Status: Implemented
Source: `fsd/done/workflow-execution-view.md` notes of 31 Dec 2026, with the clarification answers recorded in section 8.

---

## 1. Overview

The workflow canvas has two modes.

1. **Editor mode.** This is what the product has today. The user builds and changes the diagram.
2. **Execution mode.** This epic. The diagram is shown as a running or finished workflow. The user can look and select. The user cannot edit.

Typical lifecycle: build in editor mode, then test, then run in production. Testing and production both use execution mode. There is no third library mode called testing. The host opens whatever screen it needs, including a dialog that embeds an execution-mode canvas, and drives the visualization from its own runtime data.

The editor does not run the workflow. It does not call the host backend. The host tells the editor the current workflow state, the state of each element, iteration and retry counts, and which sequence flows were taken. The editor only draws that picture.

Constraints carried over from the project:

- `src/model/` and `src/bpmn/` remain free of React and UI concepts.
- Execution overlay data is not BPMN. It is not written to the BPMN file.
- Everything runs in the browser. The host may poll or subscribe to its own runtime and then call the editor.

This epic covers the `bpmn-editor` library and the Vaadin sample host, so the API is demonstrated end to end.

---

## 2. Glossary

| Term | Meaning |
| --- | --- |
| Editor mode | The current canvas: palette, editing, properties, undo, validation, and host design-time decorations. |
| Execution mode | View-only canvas that shows workflow progress. |
| Host | The application that embeds `BpmnEditor` and owns runtime data. |
| Workflow execution state | One of the five states of the whole workflow. |
| State label | Optional host text shown for the workflow state, for example `"Waiting for user"` on `paused`. |
| Element execution state | Progress of one element: `inProgress`, `waiting`, `completed`, or `failed`. An element with no state has not run, or the host has not reported it. |
| Iteration | How many times an element ran because of a loop. `1` needs no badge. |
| Retry | How many retries an element did. Separate from iteration. |
| Execution path | Sequence flows the host marks as taken in this run. |
| Execution overlay | All of the runtime visualization the host has set on one editor instance. |

---

## 3. Current Baseline

- `BpmnEditor` always mounts in what this epic calls editor mode. There is no mode prop.
- The canvas shows the palette, toolbar, properties panel (in `schema` form mode), command palette, snap-to-grid, undo, redo, validation marks, connection handles, the `+` button, default-flow controls, and the element action menu.
- Selection already publishes `selection.changed`. In `host` form mode the host already shows its own form for the selection.
- The host can already put design-time badges on elements with `elementStates` and `addElementState`. Those badges are not execution progress.
- The host can already show input and output fields, field errors, field links, and custom element actions, including Delete.
- `ui` can hide palette and toolbar controls. Hidden controls stay available to the host through the handle. There is no view-only mode that blocks dragging, connecting, and deleting.
- The Vaadin host embeds one editor instance for building a workflow. It has no testing dialog and no execution screen.

---

## 4. Functional Requirements

### Story 1: Two canvas modes

**Requirement.** The host chooses editor mode or execution mode for each editor instance. Editor mode stays the default and keeps today's behavior. Execution mode is view-only and shows progress.

**Rules**

- R1.1 The library supports exactly two modes: `editor` and `execution`. Testing is not a mode.
- R1.2 The host sets the mode when it creates the editor, and can change it later on a running instance. Omitting the mode means `editor`.
- R1.3 A host that wants testing can embed a second instance in execution mode, for example in a dialog, and load the same diagram into it. The original instance can stay in editor mode. The library does not open that dialog.
- R1.4 Changing mode does not change the diagram, the selection, or the execution overlay. Overlay data is stored on the instance. Editor mode does not draw the overlay. Execution mode draws it.
- R1.5 In execution mode the user cannot change the diagram. Dragging, connecting, dropping, resizing, deleting, the `+` button, default-flow controls, inline rename, the command palette, and keyboard edit shortcuts do nothing.
- R1.6 Host commands that change the diagram are rejected in execution mode, so a running view cannot be edited from the handle either. Overlay commands, `select`, `scrollToElement`, `get*` reads, and `importDiagram` / `newDiagram` used to load the view still work. After `newDiagram` or `importDiagram`, the host sets the overlay again.
- R1.7 Switching back to editor mode restores editing. The overlay stays stored and is drawn again the next time the instance enters execution mode.

**Acceptance criteria**

- AC1.1 An editor created with no mode behaves as it does today.
- AC1.2 In execution mode, dropping a palette element, dragging a node, drawing a flow, pressing Delete, and calling `updateElement` leave the diagram unchanged.
- AC1.3 A host can keep the builder in editor mode and open a dialog with a second `BpmnEditor` in execution mode.
- AC1.4 Setting overlay data, switching to editor mode, and switching back to execution mode shows the same overlay.

---

### Story 2: What execution mode shows

**Requirement.** Execution mode shows the workflow and its progress. It hides design-time chrome and design-time decorations.

**Rules**

- R2.1 Hidden: element palette, properties panel, toolbar (including workflow name, New, Import, Export, Validate, event log, theme, and host toolbar actions), command palette, snap-to-grid, undo, and redo.
- R2.2 Visible: the canvas, pan, zoom in, zoom out, fit view, and the minimap.
- R2.3 The user can still select an element or a sequence flow. Selection uses the same selected styling as today, without connection handles. `selection.changed` is still published, so the host can show read-only details, logs, or the current task beside the canvas.
- R2.4 Execution mode hides design-time decorations: host `elementStates` badges, input and output field lists, field-link glow, validation marks, the element action menu (Delete, gateway mode switch, and custom actions), and connection handles.
- R2.5 Element names, types, gateway fork or join marks, sequence-flow names, conditions, and default-flow pills stay visible. They are part of the diagram, not edit controls.
- R2.6 The current light or dark theme stays as it is. The user cannot toggle it from this canvas. The host can still set theme on the instance if the editor already allows that; this epic does not add a new theme API.
- R2.7 The workflow state indicator in Story 3 is part of execution chrome. It is not the editor toolbar.

**Acceptance criteria**

- AC2.1 Execution mode shows no palette, no properties panel, and no toolbar.
- AC2.2 Zoom, fit, pan, and the minimap still work.
- AC2.3 Selecting a service task publishes `selection.changed` with that element id. The properties panel does not open.
- AC2.4 An element that had a Deprecated badge, field list, and Delete action in editor mode shows none of those in execution mode.

---

### Story 3: Workflow execution state

**Requirement.** In execution mode the canvas shows the state of the whole workflow. The editor visualizes five states. The host can replace the visible label of any of them.

**Rules**

- R3.1 The five states are:

  | Id | Default label |
  | --- | --- |
  | `inProgress` | In progress |
  | `paused` | Paused |
  | `completed` | Completed |
  | `failed` | Failed |
  | `terminated` | Terminated |

- R3.2 The host may map several of its own statuses onto one of these states. Pause can mean waiting for a user, waiting for an event, or paused. The host still sends `paused`, and can set the label to the text it wants the user to see, for example `"Waiting for user"`.
- R3.3 Until the host sets a workflow state, execution mode shows no workflow-state indicator.
- R3.4 The indicator is a compact badge on the canvas. It shows the label. Color and icon distinguish the five states. `inProgress` may use a light animation. If the user prefers reduced motion, the animation is omitted.
- R3.5 The label is display text only. The editor does not interpret it. An empty or whitespace-only label is rejected.
- R3.6 Clearing the workflow state removes the indicator and keeps element overlay data.

**Acceptance criteria**

- AC3.1 Setting `paused` with no label shows `"Paused"`.
- AC3.2 Setting `paused` with label `"Waiting for user"` shows that text and the paused visualization.
- AC3.3 Setting `terminated` shows the terminated visualization. Elements keep the element states the host already set.

---

### Story 4: Element execution state

**Requirement.** Each element can show its own execution state with an icon. An element the host has not marked looks like a normal node.

**Rules**

- R4.1 The four element states are `inProgress`, `waiting`, `completed`, and `failed`.
- R4.2 `waiting` is the element form of pause. The host uses it for waiting on a user, waiting on an event, or a paused step.
- R4.3 There is no element `terminated` state. When the workflow is terminated, each element keeps the state it already had.
- R4.4 An element with no execution state has no progress icon and no progress border. That is how "not run yet" looks.
- R4.5 The icon sits on the element and has an accessible name: In progress, Waiting, Completed, or Failed. `inProgress` may blink. Reduced motion uses a static icon.
- R4.6 Several elements may be `inProgress` or `waiting` at the same time, for example after a parallel fork.
- R4.7 The host may set a state on a sub-process frame and on elements inside it independently. A call activity is one element. The editor does not open the nested workflow.
- R4.8 Element state labels are not customizable in this epic. Only the workflow state label is.

**Acceptance criteria**

- AC4.1 An unmarked element in a running workflow has no progress icon.
- AC4.2 Setting `inProgress` shows the in-progress icon. Setting `failed` replaces it with the failed icon.
- AC4.3 Clearing the state of an element returns it to the unmarked look.
- AC4.4 Two parallel tasks can both show `inProgress`.

---

### Story 5: Iteration and retry

**Requirement.** The host can show how many times an element ran in a loop, and how many times it retried. The two counts are independent.

**Rules**

- R5.1 Iteration and retry are whole numbers `0` or greater. Any other value is rejected.
- R5.2 Iteration `0` or `1`, and a missing iteration, show no iteration badge. Iteration `2` or more shows the count on the element.
- R5.3 Retry `0` and a missing retry show no retry badge. Retry `1` or more shows the count. The first attempt is not a retry, so the host sends `0` until a retry happens, then `1` after the first retry.
- R5.4 An element can show a state icon, an iteration badge, and a retry badge together.
- R5.5 Counts can be set on an unmarked element. The counts still appear. The host should normally set a state as well.

**Acceptance criteria**

- AC5.1 Iteration `1` and retry `0` show neither count.
- AC5.2 Iteration `3` shows an iteration badge of `3`. Retry `2` on the same element shows a separate retry badge of `2`.
- AC5.3 Changing retry does not change the iteration badge.

---

### Story 6: Execution path

**Requirement.** The host marks which sequence flows belong to the path this run actually took. The editor highlights those flows.

**Rules**

- R6.1 A flow is either on the path or not. The default is not on the path.
- R6.2 A flow on the path uses a distinct stroke, different from the default edge, hover, and selection. Selection of a path flow still shows the selection treatment as well.
- R6.3 Elements are not given a separate "on the path" style. Their progress is shown only through Story 4 and Story 5.
- R6.4 Flows that were not taken keep the normal edge style. The editor does not mute the rest of the diagram.
- R6.5 The editor does not count how many times a flow was taken. A looped flow is either marked or not.
- R6.6 The editor does not infer the path from element states. The host marks each taken flow, including flows inside a sub-process.

**Acceptance criteria**

- AC6.1 Marking `Flow_1` as taken highlights that edge. `Flow_2` stays at the default style.
- AC6.2 Clearing the mark on `Flow_1` restores the default edge style.
- AC6.3 An element at the end of a highlighted flow does not get extra path styling unless the host also sets its execution state.

---

### Story 7: Host control of the overlay

**Requirement.** The host can set the mode and the execution overlay. Overlay writes are not undo steps and are not saved in the BPMN file.

**Rules**

- R7.1 The host can:
  - set the mode to `editor` or `execution`
  - set the workflow state and optional label
  - set the state of each element
  - set iteration and retry of each element
  - mark a sequence flow as part of the execution path
- R7.2 Incremental commands update one fact and leave the rest of the overlay unchanged. A bulk command replaces the whole overlay, which suits a host that polls a running instance.
- R7.3 Clearing the overlay removes workflow state, element states, counts, and path marks.
- R7.4 Overlay data follows an element or flow when its id changes. Removing an element hides its overlay. Undo of that removal is only possible in editor mode, and then the overlay comes back with the element.
- R7.5 `newDiagram` and `importDiagram` clear the overlay. The host sets it again after loading a diagram into an execution instance.
- R7.6 Overlay commands work in both modes. Only execution mode draws them. A host can prepare the overlay before switching to execution mode.
- R7.7 A command for an unknown element or flow id returns `not_found` and changes nothing. An unknown state, an empty label, or an invalid count is rejected and changes nothing.
- R7.8 The host can read the current mode and the current overlay.
- R7.9 Overlay changes publish no canvas event. They do not go through `subscribeToChanges`. Selection events are unchanged.

**Suggested handle surface** (names may be adjusted in implementation if the meaning stays the same):

```ts
type CanvasMode = 'editor' | 'execution';
type WorkflowExecutionState = 'inProgress' | 'paused' | 'completed' | 'failed' | 'terminated';
type ElementExecutionState = 'inProgress' | 'waiting' | 'completed' | 'failed';

interface WorkflowExecution {
  state: WorkflowExecutionState;
  label?: string;
}

interface ElementExecution {
  state?: ElementExecutionState | null;
  iteration?: number | null;
  retry?: number | null;
}

interface ExecutionOverlay {
  workflow: WorkflowExecution | null;
  elements: Record<string, ElementExecution>;
  path: string[]; // sequence flow ids
}

interface BpmnEditorHandle {
  setMode(mode: CanvasMode): CommandResult;
  getMode(): CanvasMode;
  setWorkflowExecution(value: WorkflowExecution | null): CommandResult;
  setElementExecution(id: string, value: ElementExecution | null): CommandResult;
  setConnectionOnPath(id: string, onPath: boolean): CommandResult;
  setExecutionOverlay(overlay: ExecutionOverlay | null): CommandResult;
  getExecutionOverlay(): ExecutionOverlay;
}
```

`setElementExecution` replaces that element's overlay entry. `null` clears the element. Omitting a field in a later replace also clears that field. `setExecutionOverlay(null)` clears everything.

**Acceptance criteria**

- AC7.1 After `setElementExecution('Task_1', { state: 'inProgress', retry: 1 })`, a later `setElementExecution('Task_1', { state: 'completed', retry: 1, iteration: 2 })` shows completed, retry `1`, and iteration `2`.
- AC7.2 `setConnectionOnPath('Flow_9', true)` with an unknown id returns `not_found`.
- AC7.3 Importing a diagram clears a previously highlighted path.
- AC7.4 `getExecutionOverlay()` returns the values last set, including while the instance is in editor mode.

---

### Story 8: Vaadin sample host

**Requirement.** The sample host demonstrates both modes: building, a host-owned testing dialog, and a production execution view.

**Rules**

- R8.1 The Vaadin wrapper exposes mode and the overlay commands, matching the library.
- R8.2 The builder screen stays in editor mode. A Test action opens a dialog whose canvas is a second editor instance in execution mode, loaded with the current BPMN XML.
- R8.3 The sample host owns a simple driver for the dialog: it can start a mock run, advance element and flow overlay data, pause with a custom label, complete, fail, or terminate. The library still does not execute BPMN.
- R8.4 Closing the dialog returns the user to the builder so the workflow can be fixed. The builder instance is unchanged by the dialog overlay.
- R8.5 A production-style view shows only the execution canvas. The host sets mode `execution` and pushes overlay data. There is no palette and no edit path on that screen.
- R8.6 The sample host maps at least one of its own statuses onto a library state with a custom label, for example waiting for a user shown as `paused` with label `"Waiting for user"`.

**Acceptance criteria**

- AC8.1 From the builder, Test opens a dialog that shows the same diagram in execution mode, with no palette.
- AC8.2 Advancing the mock run updates element icons, counts, and highlighted flows in the dialog.
- AC8.3 Closing the dialog and changing the diagram in the builder does not require a library testing mode.
- AC8.4 The production view cannot drag elements or open the properties panel. Selecting an element still lets the host show details.

---

## 5. Visualization notes

These notes fix the picture. Exact colors belong in `DESIGN.md` when the work is implemented.

- Workflow indicator: canvas overlay, not a toolbar. One badge, label plus state styling.
- Element state: small icon on the element. Do not rely on color alone.
- Iteration badge and retry badge are visually distinct, for example a loop count and a retry count.
- Path stroke is stronger or otherwise distinct from the default zinc edge, and remains distinct when the flow is selected.
- Execution mode keeps the same node cards, pills, and gateway shapes as editor mode.

---

## 6. Non-Functional Requirements

- NFR1 Overlay commands do not rebuild the diagram model. They only change view data used by execution mode.
- NFR2 Setting overlay data for one element or flow updates that item. A bulk replace updates the canvas once.
- NFR3 `prefers-reduced-motion` disables blink and other progress animation.
- NFR4 State is available to assistive technology through the icon's accessible name and the workflow label.
- NFR5 `npm run build` and `npm test` pass. Tests cover mode switching, blocked edits, the five workflow states and custom label, the four element states, unmarked elements, iteration and retry badge rules, path highlighting, overlay lifecycle (id change, import clear), and rejected commands.
- NFR6 The Vaadin host tests cover config or commands for mode and at least one overlay write.

---

## 7. Out of Scope

- A library testing mode, a built-in test runner, or token simulation.
- The editor executing BPMN, calling a server, or storing run history.
- Host screens other than the Vaadin sample: each product host builds its own production UI around execution mode.
- Editing in execution mode, including comments, assignment, and completing a user task on the canvas. The host can do that in its own panel beside the canvas.
- Customizing element state labels, icons, or colors.
- A fifth element state for terminate or interrupt.
- Inferring the execution path or counts from the diagram.
- Showing how many times a sequence flow was taken.
- Muting untaken branches.
- Keeping design-time badges, fields, validation, or element actions in execution mode.
- Animating a token moving along a flow.
- Persisting overlay data in BPMN XML or in `localStorage`.
- Collaborative execution views.

---

## 8. Decisions Recorded

| ID | Decision | Source |
| --- | --- | --- |
| D1 | The library has editor mode and execution mode only. Testing is the host opening execution mode, for example in a dialog. | Epic notes, confirmed |
| D2 | Workflow visualization supports five states: `inProgress`, `paused`, `completed`, `failed`, `terminated`. The host may override the label of any of them. | Clarification |
| D3 | An element with no execution state looks like a normal node. There is no "not started" badge. | Clarification |
| D4 | Elements have no terminate state. When the workflow is terminated, elements keep the state they already had. | Clarification |
| D5 | Selection stays available and still publishes `selection.changed`, so the host can show read-only details. The properties panel stays hidden. | Clarification |
| D6 | Execution chrome keeps pan, zoom, fit view, and the minimap. Theme, export, workflow name, undo, redo, and validation marks are hidden. | Clarification |
| D7 | The execution path highlights taken sequence flows only. Elements are not given a separate path style. | Clarification |
| D8 | Execution mode hides design-time decorations: host state badges, field lists, custom actions, and Delete. | Clarification |
| D9 | Show retry when the count is `1` or more. Show iteration when the count is `2` or more. `0` shows nothing. | Clarification |
| D10 | Scope is the library plus the Vaadin sample host. | Clarification |
| D11 | Overlay data can be prepared in either mode and is drawn only in execution mode. Diagram-changing host commands are rejected in execution mode. | Refinement, so a production canvas cannot be edited through the handle |
| D12 | Element state labels are fixed. Only the workflow label is host-controlled, matching the original notes. | Refinement |

---

## 9. Suggested Delivery Order

1. Mode on the editor: prop, `setMode`, hide edit chrome and decorations, block user edits and diagram commands.
2. Overlay store and handle commands, with lifecycle and validation of ids, states, and counts. No drawing yet, covered by unit tests.
3. Draw workflow state, element state icons, iteration, retry, and path highlighting.
4. Selection, pan, zoom, fit, minimap, and `selection.changed` in execution mode.
5. Vaadin wrapper commands and config.
6. Vaadin builder Test dialog with a mock driver, then the production execution view.
7. README and `DESIGN.md` updates for the public mode and overlay API.
