## story 1 - when i add an element i want to define the type of the element
when i add a new element to a category i want to declare on a new type of element. for example i want to add a script task element.
When i declare on a new type i want to be able to define what are the properties of this new type. the data assoicate with this type.
this data does not need to be part of the bpmn xml. for now it will be managed internally.

## story 2 - i want to declare the inputs of an element and the outputs of an element
- Applies to serviceTask, externalTask, callActivity, userTask and subProcess. externalTask is a new type, saved as a bpmn:serviceTask marked bpe:taskType="external".
- The host declares fields on the palette entry (requires hostRef) and can replace them per element with setElementFields.
- A field has a name and an optional type. Only root-level fields are shown, and no values.
- A toggle on the element opens a read-only list below it (below the title bar for a sub-process), with Inputs above Outputs. The list may cover other elements.
- The host marks fields invalid with setFieldErrors. Invalid fields get a red border and also count as element errors.
- Clicking a field selects the element and publishes element.fieldClicked, so the host can focus the field in its form.
- Timer and Schedule have no list. The duration or date and time shown on the element itself is enough.
- See "Input and output fields" in README.md.

## story 3 - when i add an element i want to define the list of actions it supported
- Applies to every element type. Delete is always part of the list, and so is the mode switch of parallel and inclusive gateways.
- An action has a label, an icon and an optional id. It appears as an icon in the menu above the element on hover or selection, with the label as its tooltip.
- The host declares actions on the palette entry (requires hostRef) and can replace them per element with setElementActions. The Add element dialog has an Actions section for the same purpose.
- Clicking an action publishes action.triggered with menu "element", the action id, the element id and its hostRef. The selection does not change.
- See "Element actions" in README.md.