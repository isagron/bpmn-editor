declare module 'bpmn-moddle' {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export type ModdleElement = Record<string, any>;

  export interface FromXmlResult {
    rootElement: ModdleElement;
    references: unknown[];
    warnings: unknown[];
  }

  export interface ToXmlResult {
    xml: string;
  }

  export default class BpmnModdle {
    constructor(packages?: Record<string, unknown>, options?: Record<string, unknown>);
    fromXML(xml: string, rootElement?: string): Promise<FromXmlResult>;
    toXML(element: ModdleElement, options?: { format?: boolean; preamble?: boolean }): Promise<ToXmlResult>;
    create(type: string, attrs?: Record<string, unknown>): ModdleElement;
  }
}
