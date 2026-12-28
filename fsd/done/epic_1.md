Story 1: I want to have input sections it will represents inputs
Story 2: I want to be able to add a new element to each left panel category, like we did for actions. when i add the element i should select the bpmn type and the element name.
story 3: I want the left panel will be comletly configurable from json. The json will specified the categories, from root level and lower. Elements for now always live on the leafs. for each element i should be able to select the icon from predefine library and the color of the icon. i can select the color for all folder or for specific element.
Story 4: when i add an element i may assoicate it with a server id, on top of the client id that generated.
story 5: add support for decsition node that act like includive gateway, meaning that the flow can continue to multiple flows based on condition. user must select the default outgoing flow. this node also use as join node. call it multiple decision, you can suggest a better name.
story 6: validation
- start node can have only a single outgoing flow, and no incoming flow
- end node can't have outgoing flow only incoming
- decision node must have only 2 outgoing flow
- add support for timer node act like account down
- add support for schedule node, that wait until specific date
- add support for "message event" - event that wait until certain message received
- add support for nested workflow node
- add support for inline sub-process, act like frame group, must include start and end node.

