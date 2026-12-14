import {
  AlertTriangle,
  ArrowRightLeft,
  Database,
  LayoutGrid,
  MonitorCheck,
  Server,
} from "lucide-react";
import { EdgeKind, WorkflowNodeType } from "../../types/workflow";

export interface NodeTypeOption {
  type: WorkflowNodeType;
  label: string;
  shortLabel: string;
  description: string;
  defaultTitle: string;
  idPrefix: string;
  icon: typeof LayoutGrid;
  accentText: string;
  accentBg: string;
  accentBorder: string;
  accentHexLight: string;
  accentHexDark: string;
}

/**
 * Single source of truth for all valid workflow node types.
 * Order matches the clockwise layout around the radial menu.
 */
export const WORKFLOW_NODE_TYPE_OPTIONS: NodeTypeOption[] = [
  {
    type: "ui",
    label: "Interface",
    shortLabel: "UI",
    description: "Table, modal, form, or user-triggered screen",
    defaultTitle: "New Interface Screen",
    idPrefix: "ui",
    icon: LayoutGrid,
    accentText: "text-[#5B645E] dark:text-[#8E96A0]",
    accentBg: "bg-[#EDEFEA] dark:bg-[#21252B]",
    accentBorder: "border-[#5B645E] dark:border-[#8E96A0]",
    accentHexLight: "#5B645E",
    accentHexDark: "#8E96A0",
  },
  {
    type: "endpoint",
    label: "API Endpoint",
    shortLabel: "API",
    description: "HTTP request with payload, response, and errors",
    defaultTitle: "New API Endpoint",
    idPrefix: "api",
    icon: Server,
    accentText: "text-[#0F52BA] dark:text-[#5CA3FF]",
    accentBg: "bg-[#EBF2FC] dark:bg-[#17243A]",
    accentBorder: "border-[#0F52BA] dark:border-[#5CA3FF]",
    accentHexLight: "#0F52BA",
    accentHexDark: "#5CA3FF",
  },
  {
    type: "parser",
    label: "Parser",
    shortLabel: "Parser",
    description: "Transforms or maps API data to UI state",
    defaultTitle: "New Response Parser",
    idPrefix: "parse",
    icon: ArrowRightLeft,
    accentText: "text-[#5B4B8A] dark:text-[#A393D6]",
    accentBg: "bg-[#F2EFF8] dark:bg-[#221D32]",
    accentBorder: "border-[#5B4B8A] dark:border-[#A393D6]",
    accentHexLight: "#5B4B8A",
    accentHexDark: "#A393D6",
  },
  {
    type: "service",
    label: "Core Service",
    shortLabel: "Service",
    description: "Ledger, queue, worker, or backend domain service",
    defaultTitle: "New Core Service",
    idPrefix: "svc",
    icon: Database,
    accentText: "text-[#A86400] dark:text-[#E2A23B]",
    accentBg: "bg-[#FCF6EB] dark:bg-[#281F12]",
    accentBorder: "border-[#A86400] dark:border-[#E2A23B]",
    accentHexLight: "#A86400",
    accentHexDark: "#E2A23B",
  },
  {
    type: "display",
    label: "Display State",
    shortLabel: "Display",
    description: "Rendered success state, table update, or store view",
    defaultTitle: "New Display State",
    idPrefix: "view",
    icon: MonitorCheck,
    accentText: "text-[#157347] dark:text-[#48B884]",
    accentBg: "bg-[#EFF8F3] dark:bg-[#12261E]",
    accentBorder: "border-[#157347] dark:border-[#48B884]",
    accentHexLight: "#157347",
    accentHexDark: "#48B884",
  },
  {
    type: "error",
    label: "Error State",
    shortLabel: "Error",
    description: "Failure banner, fallback screen, or retry handler",
    defaultTitle: "New Error State",
    idPrefix: "err",
    icon: AlertTriangle,
    accentText: "text-[#C2272D] dark:text-[#F06469]",
    accentBg: "bg-[#FDF2F2] dark:bg-[#2A1517]",
    accentBorder: "border-[#C2272D] dark:border-[#F06469]",
    accentHexLight: "#C2272D",
    accentHexDark: "#F06469",
  },
];

export const NODE_TYPE_OPTION_MAP: Record<WorkflowNodeType, NodeTypeOption> =
  Object.fromEntries(
    WORKFLOW_NODE_TYPE_OPTIONS.map((option) => [option.type, option]),
  ) as Record<WorkflowNodeType, NodeTypeOption>;

export interface EdgeKindOption {
  kind: EdgeKind;
  label: string;
  description: string;
  dotClass: string;
}

export const EDGE_KIND_OPTIONS: EdgeKindOption[] = [
  {
    kind: "happy",
    label: "Data flow",
    description: "Primary user action or service call",
    dotClass: "bg-[#0F52BA] dark:bg-[#5CA3FF]",
  },
  {
    kind: "success",
    label: "Success",
    description: "2xx response or completed state update",
    dotClass: "bg-[#157347] dark:bg-[#48B884]",
  },
  {
    kind: "error",
    label: "Error path",
    description: "4xx/5xx failure or fallback branch",
    dotClass: "bg-[#C2272D] dark:bg-[#F06469]",
  },
  {
    kind: "async",
    label: "Async / retry",
    description: "Webhook, queued worker, or polling step",
    dotClass: "bg-[#A86400] dark:bg-[#E2A23B]",
  },
];

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
