export type WorkflowNodeType =
  "ui" | "endpoint" | "parser" | "service" | "display" | "error";

export type EdgeKind = "happy" | "success" | "error" | "async";

export type LayoutDirection = "LR" | "TB";

export interface NodeErrorCase {
  statusCode: string;
  code: string;
  targetNodeId?: string;
  description: string;
  recoveryAction?: string;
}

export interface WorkflowNodeSpec {
  id: string;
  type: WorkflowNodeType;
  filePath: string;
  title: string;
  summary: string;
  trigger?: string;
  method?: string;
  endpoint?: string;
  auth?: string;
  payload?: string;
  payloadLanguage?: string;
  response?: string;
  responseLanguage?: string;
  parsingRules: string[];
  displayRules: string[];
  errorCases: NodeErrorCase[];
  recovery?: string;
  lineNumber: number;
  snippet?: string;
  snippetLanguage?: string;
}

export interface WorkflowEdgeSpec {
  id: string;
  source: string;
  target: string;
  label: string;
  kind: EdgeKind;
  lineNumber: number;
}

export interface ParseDiagnostic {
  severity: "error" | "warning";
  message: string;
  lineNumber: number;
  nodeId?: string;
}

export interface WorkflowMetadata {
  title: string;
  domain: string;
  feature: string;
  owner: string;
  jira: string;
  direction: LayoutDirection;
  overview?: string;
}

export interface ParsedWorkflow {
  metadata: WorkflowMetadata;
  nodes: WorkflowNodeSpec[];
  edges: WorkflowEdgeSpec[];
  diagnostics: ParseDiagnostic[];
}
