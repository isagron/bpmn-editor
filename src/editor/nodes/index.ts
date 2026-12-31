import type { EdgeTypes, NodeTypes } from '@xyflow/react';
import { EndEventNode } from './EndEventNode';
import { EventBasedGatewayNode } from './EventBasedGatewayNode';
import { ExclusiveGatewayNode } from './ExclusiveGatewayNode';
import { MultiRouterNode } from './MultiRouterNode';
import { ParallelGatewayNode } from './ParallelGatewayNode';
import { ExternalTaskNode } from './ExternalTaskNode';
import { ServiceTaskNode } from './ServiceTaskNode';
import { StartEventNode } from './StartEventNode';
import { UserTaskNode } from './UserTaskNode';
import { CatchEventNode } from './CatchEventNode';
import { CallActivityNode } from './CallActivityNode';
import { SubProcessNode } from './SubProcessNode';
import { SequenceFlowEdge } from '../edges/SequenceFlowEdge';

export const nodeTypes: NodeTypes = {
  startEvent: StartEventNode,
  endEvent: EndEventNode,
  serviceTask: ServiceTaskNode,
  externalTask: ExternalTaskNode,
  exclusiveGateway: ExclusiveGatewayNode,
  parallelGateway: ParallelGatewayNode,
  inclusiveGateway: MultiRouterNode,
  eventBasedGateway: EventBasedGatewayNode,
  userTask: UserTaskNode,
  timerEvent: CatchEventNode,
  scheduleEvent: CatchEventNode,
  messageEvent: CatchEventNode,
  callActivity: CallActivityNode,
  subProcess: SubProcessNode,
};

export const edgeTypes: EdgeTypes = {
  sequenceFlow: SequenceFlowEdge,
};
