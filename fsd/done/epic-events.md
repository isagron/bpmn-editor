# Epics - editor events
I want the editor to publish events on any change in the canvas. 
1. element added
2. element removed
3. connection added
4. connection removed
5. connection source and target change
6. element position change
7. etc

** suggest other events that i may forgot. the events relevant only to the canvas, i don't want to listen to events on the pallate.


## story 1 - event log
- I want all the events of the current session to be loged, event should include all the details

## story 2 - event log configuraiton
I want to be able to control which events are loged. I want to have the ability to condigure it from the UI.

## Story 3 - event registration and subscription
vents from different compoennt should be send to a message bus where subscriber can register to events per type in a single place.
For testing create a sub-scriber that log the event to the console.