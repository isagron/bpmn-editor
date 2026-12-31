# Validations configuration
As a host application, I want to control the validations that apply to each element and to the workflow.

## story 1: validation configuration
The host gives the editor a JSON configuration that says which validations apply to each BPMN element type and to the whole workflow. Story 4 lists the available rules and their defaults.

### Providing the configuration
- The host can pass the configuration when it creates the editor, and replace it later while the editor is running.
- The configuration is optional. Without one, the editor uses the default of every rule.
- A new configuration replaces the previous one completely. Any rule it leaves out goes back to its default.
- The host can clear the configuration to return to all defaults.
- The configuration belongs to the editor. It is not saved in the BPMN file, and it stays in effect after a new diagram or an import.
- Changing the configuration does not change the diagram and is not an undo step. The editor validates the diagram again and publishes the result as described in story 3.

### Invalid configuration
The editor checks the whole configuration before applying it. A configuration is invalid when, for example:
- It is not valid JSON, or it names an unknown BPMN type or rule.
- A value has the wrong type, or a limit is negative or not a whole number.
- A minimum is greater than its maximum.
- It changes a fixed value, or loosens a limit set by a built-in rule in story 5.

When the configuration is invalid, the editor rejects all of it and keeps the configuration it had. If there was none, it uses the defaults. The editor reports every problem to the host, each with the location in the JSON and a message.

## story 2: host may indicate an element or the workflow is invalid
An element can be valid in the flow and still be invalid for the host. For example, the host owns the element's properties, and one required property is missing. The host can report such problems so the user sees them in the editor.

### Errors for an element
- The host can mark an element invalid by giving it a list of error messages.
- Each call replaces that element's host errors, and an empty list clears them.
- The editor rejects the call when the element does not exist or a message is empty.
- The errors stay with the element when its id changes.
- Removing an element hides its errors. Undo or redo brings them back with the element.

### Errors for the workflow
- The host can also mark the whole workflow invalid, for problems that belong to no single element. For example, the workflow has no owner in the host application.
- The host sets and clears these errors the same way as for an element.

### How host errors behave
- The editor keeps host errors separately from its own. The validation state combines both, so an element or the workflow is valid only when neither has errors.
- Host errors are shown and published like the editor's own errors, as described in stories 3 and 4.
- Setting host errors is not an undo step, and the errors are not saved in the BPMN file.
- A new diagram or an import clears all host errors.

## story 3: publish the validation state
The host handles events asynchronously. If the events of one change arrive separately, the host can see a half-applied change. The editor therefore delivers each change to the host as a single notification.

- Each change to the diagram produces one notification that holds all of its events, in order, together with the resulting validation state.
- The validation state is computed after the whole change is applied.
- The notification includes the validation state of every element the events refer to, and of every other element whose validation state changed as a result. For example, deleting a flow can make the gateway it came from invalid.
- The notification includes the validation state of the whole workflow, including errors that belong to no single element, such as a missing required element.
- Each validation state says whether it is valid. An invalid state lists its errors, each with a message and whether it came from the editor or the host.
- After a new diagram or an import, the notification includes the validation state of every element.
- When the host changes its own errors for an element or for the workflow, or changes the validation configuration, the editor sends a notification with the updated validation state.
- The host can also read the current validation state at any time.
- Notifications arrive in the order the changes happened.

## story 4: configurable validations for each BPMN type and for the workflow

Every rule has a default value. The default applies when the host gives no configuration or leaves that rule out.
- Each value is overridden on its own. For example, setting only `outgoing.max` for a type keeps the default `outgoing.min`.
- The host sets a configurable maximum to `null` to make it unlimited.
- The default limits are the ones the editor has today, apart from the new built-in rules in story 5.
- A value marked "fixed" comes from a built-in rule. The host cannot change it. For the other limits set by built-in rules, the host can only make them stricter, for example raising the minimum of 2 outgoing flows on a fork to 3.

### Rules per BPMN type
All BPMN types support the following configuration rules:

| Rule | Setting | Default |
| --- | --- | --- |
| Minimum number of incoming flows | `incoming.min` | 0, or the value in the table below |
| Maximum number of incoming flows | `incoming.max` | Unlimited, or the value in the table below |
| Minimum number of outgoing flows | `outgoing.min` | 0, or the value in the table below |
| Maximum number of outgoing flows | `outgoing.max` | Unlimited, or the value in the table below |
| The element must have a name | `nameRequired` | `false` |
| Types that may connect into this element | `incoming.allowedTypes` | All types |
| Types that this element may connect out to | `outgoing.allowedTypes` | All types. For `eventBasedGateway`, only `timerEvent`, `scheduleEvent` and `messageEvent` |
| Types that may not connect into this element | `incoming.blockedTypes` | None |
| Types that this element may not connect out to | `outgoing.blockedTypes` | None |

These types have their own defaults for the number of flows. All other types use the general defaults above.

| Type | Incoming min | Incoming max | Outgoing min | Outgoing max |
| --- | --- | --- | --- | --- |
| `startEvent` | 0 (fixed) | 0 (fixed) | 0 | 1 |
| `endEvent` | 0 | Unlimited | 0 (fixed) | 0 (fixed) |
| `exclusiveGateway` | 0 | Unlimited | 2 | 2 |
| `eventBasedGateway` | 0 | Unlimited | 2 | Unlimited |
| `inclusiveGateway` fork | 0 | Unlimited | 2 | Unlimited |
| `inclusiveGateway` join | 2 | Unlimited | 1 (fixed) | 1 (fixed) |
| `parallelGateway` fork | 0 | Unlimited | 2 | Unlimited |
| `parallelGateway` join | 2 | Unlimited | 1 (fixed) | 1 (fixed) |

- An event-based gateway follows the BPMN standard by default: at least two outgoing flows, each leading to an intermediate catch event. The host can change both defaults, and the `+` menu on the gateway offers only the types its outgoing rule allows.
- For inclusive and parallel gateways, the host sets these rules under `fork` and `join`, as shown in story 6.
- A connection is allowed only when the rules of both its source and its target allow it. If a type appears in both the allowed and the blocked list, it is blocked.

### Rules for the whole workflow
The host can configure the following rules for the workflow:
- **Number of elements per type.** A minimum, a maximum, or both for any BPMN type. For example, exactly one start event, at least one end event, or at most five sub-processes. A maximum of 0 forbids the type.
- **Total number of elements.** A maximum for the whole workflow. Elements inside sub-processes count, and flows do not.
- **Reachable from a start event.** Every element must have a path of flows leading to it from a start event.
- **Able to reach an end event.** Every element must have a path of flows leading from it to an end event.
- **No loops.** Following the flows must never lead back to an element already on the same path.
- **Workflow name.** The workflow must have a name. A name made only of spaces counts as missing.

| Rule | Setting | Default |
| --- | --- | --- |
| Minimum number of elements of a type | `count.<type>.min` | 0 |
| Maximum number of elements of a type | `count.<type>.max` | Unlimited |
| Where elements of a type are counted | `count.<type>.scope` | `"top"`, the top level only |
| Minimum number of elements of a type in each sub-process | `subProcessCount.<type>.min` | 0. For `startEvent` it is 1 (fixed), and for `endEvent` it is 1 |
| Maximum number of elements of a type in each sub-process | `subProcessCount.<type>.max` | Unlimited. For `startEvent` it is 1 (fixed) |
| Total number of elements | `maxElements` | Unlimited |
| Reachable from a start event | `reachableFromStart` | `false` |
| Able to reach an end event | `reachesEnd` | `false` |
| Loops allowed | `allowLoops` | `true` |
| The workflow must have a name | `nameRequired` | `false` |

### Counting elements when there are sub-processes
- By default, the number of elements per type counts only the top level of the workflow. Requiring exactly one start event therefore still allows a start event inside each sub-process.
- The host can instead ask for a limit to count the whole workflow, including the elements inside sub-processes (`"scope": "all"`).
- The host can set separate per-type limits that apply to the content of each sub-process (`subProcessCount`). The built-in rules in story 5 still apply there.

### Checking reachability and loops
- The top level and the content of each sub-process are checked separately, because flows cannot cross a sub-process boundary. Elements inside a sub-process are checked against that sub-process's own start and end events.
- A sub-process counts as one element in the level that contains it.
- If a level has no start event, none of its elements can be reached from one. The same applies to a level with no end event.

### Reporting errors
- Breaking a rule never blocks the user. The user can still draw the flow or add the element, and the editor reports an error and marks the affected element or the workflow invalid. For example, the user can draw a third outgoing flow from an exclusive gateway, which then becomes invalid.
- The editor validates after every change, so the mark appears right away and disappears as soon as the problem is fixed. The user does not need to run Validate.
- The same applies to errors that come from an import, a change to the configuration, or undo and redo.
- A broken per-type rule marks the element it applies to invalid. For a connection that is not allowed, that is the element whose rule forbids it, or both elements when both rules forbid it.
- The only exceptions are the connections listed in story 5 that the editor refuses to create.
- Too few or too many elements, and a missing workflow name, are workflow errors. They belong to no single element.
- A broken per-type limit inside a sub-process is reported on that sub-process.
- An element that fails a reachability rule is marked invalid. When loops are forbidden, every element in the loop is marked invalid.
- All errors appear in the count on the Validate button, in the Validate panel and in the export warning. When the Validate button or the toolbar is hidden, the editor still shows the marks on elements and the workflow errors on the canvas.
- The workflow is valid only when it has no workflow errors and all of its elements are valid.
- Errors are published as described in story 3.

### Example
```json
{
  "types": {
    "userTask": {
      "incoming": { "min": 1 },
      "outgoing": { "min": 1, "max": 1, "blockedTypes": ["userTask"] },
      "nameRequired": true
    },
    "exclusiveGateway": { "outgoing": { "max": null } }
  },
  "workflow": {
    "count": {
      "startEvent": { "min": 1, "max": 1 },
      "endEvent": { "min": 1 },
      "userTask": { "max": 20, "scope": "all" }
    },
    "subProcessCount": {
      "callActivity": { "max": 0 }
    },
    "maxElements": 100,
    "reachableFromStart": true,
    "reachesEnd": true,
    "allowLoops": false,
    "nameRequired": true
  }
}
```

## story 5: built-in validations
The following rules always apply, and the host cannot turn them off. Some of them are stricter than the BPMN standard, which for example makes the default flow of a gateway optional.

Breaking a rule marks the element invalid without blocking the user, as described in story 4. The host can make a minimum stricter through the configuration in story 4.

### Gateways
Story 6 describes how the editor knows whether an inclusive or parallel gateway is a fork or a join.
- An exclusive gateway must have exactly one default flow.
- Every outgoing flow of an exclusive gateway must have a condition expression or be the default flow. The error is reported on the gateway and names the flow.
- An inclusive fork must have exactly one default flow. An inclusive join needs none.
- An inclusive or parallel fork must have at least two outgoing flows.
- An inclusive or parallel join must have at least two incoming flows and exactly one outgoing flow.

### Sub-processes
- Each sub-process must contain exactly one start event and at least one end event. Errors are reported on the sub-process.

### Identity
- Every id in the diagram must be unique.
- An element with a `hostRef` must match an entry in the current palette, and its BPMN type must be the type of that entry.

### Connections the editor refuses
The editor does not let the user create these connections, and shows the reason:
- A flow from an element to itself
- A flow across a sub-process boundary
- A flow into a start event
- A flow out of an end event

If an imported diagram already contains one of these flows, the editor reports it as an error.

## story 6: gateway fork and join mode
Inclusive and parallel gateways can split the flow (fork) or merge it (join). The editor should know the mode of each gateway, so it can apply the right validations to it. Exclusive and event-based gateways have no fork or join mode.

### Choosing the mode
- The palette can offer separate entries for fork and join, for example "Parallel fork" and "Parallel join". Each entry presets the mode.
- The mode is known as soon as the gateway is placed, before any flow is connected.
- The canvas shows whether a gateway is a fork or a join, with a distinct icon or label.
- The user can switch a gateway between fork and join after placing it. Existing flows are kept, and validation reports any that break the rules of the new mode.

### Storing the mode
- The mode is stored in the standard BPMN attribute `gatewayDirection`: `Diverging` for fork and `Converging` for join.
- Import reads the attribute and export writes it back.
- Element snapshots in events and in `getElement` and `getDiagram` include the mode, so the host can see it.

### Validating by mode
- The rules in story 5 that depend on the mode use the stored mode.
- For inclusive gateways, the default flow rule applies only to forks. The single outgoing flow of a join needs no default. Exclusive gateways have no mode, so their default flow and condition rules always apply.
- When a mode limits the number of flows, the user can still draw an extra flow, and the editor marks the gateway invalid. For example, a join with a second outgoing flow is invalid.
- The number of incoming flows of a fork is configurable. The host can set a minimum and a maximum. By default the minimum is 0 and the maximum is unlimited.
- The validation configuration in story 4 can set rules separately for fork and join:

```json
{
  "types": {
    "inclusiveGateway": {
      "fork": { "incoming": { "min": 1, "max": 1 }, "outgoing": { "min": 2 } },
      "join": { "incoming": { "min": 2 }, "outgoing": { "min": 1, "max": 1 } }
    }
  }
}
```

### Gateways without a mode
Imported files may omit `gatewayDirection` or set it to `Unspecified`. For those gateways the editor infers the mode from their flows:
- More than one outgoing flow and at most one incoming flow: fork.
- More than one incoming flow and at most one outgoing flow: join.
- More than one incoming and more than one outgoing flow: fork when there are more outgoing than incoming flows, join when there are more incoming than outgoing flows, and fork when the counts are equal. The rules of the chosen mode then apply.
- Otherwise the mode is undetermined, and validation reports that the gateway needs another flow or an explicit mode.
