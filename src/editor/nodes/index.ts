import type { EdgeTypes, NodeTypes } from '@xyflow/react';
import { EndEventNode } from './EndEventNode';
import { ExclusiveGatewayNode } from './ExclusiveGatewayNode';
import { MultiRouterNode } from './MultiRouterNode';
import { ParallelGatewayNode } from './ParallelGatewayNode';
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
  exclusiveGateway: ExclusiveGatewayNode,
  parallelGateway: ParallelGatewayNode,
  inclusiveGateway: MultiRouterNode,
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
