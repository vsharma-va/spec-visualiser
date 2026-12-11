import { memo, useCallback } from "react";
import { Handle, NodeProps, Position } from "@xyflow/react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Database,
  LayoutGrid,
  MonitorCheck,
  Server,
} from "lucide-react";
import { FlowNodeData } from "../parser/dagreLayout";
import { WorkflowNodeType } from "../types/workflow";

const NODE_TYPE_META: Record<
  WorkflowNodeType,
  {
    label: string;
    icon: typeof LayoutGrid;
    accentText: string;
    headerBg: string;
    selectedBorder: string;
  }
> = {
  ui: {
    label: "UI Component",
    icon: LayoutGrid,
    accentText: "text-slate-700",
    headerBg: "bg-slate-50/80",
    selectedBorder: "border-purple-600 border-2 ring-4 ring-blue-600/40",
  },
  endpoint: {
    label: "API Endpoint",
    icon: Server,
    accentText: "text-blue-700",
    headerBg: "bg-blue-50/45",
    selectedBorder: "border-blue-600 border-2 ring-4 ring-blue-600/40",
  },
  parser: {
    label: "Response Parser",
    icon: ArrowRightLeft,
    accentText: "text-indigo-700",
    headerBg: "bg-indigo-50/45",
    selectedBorder: "border-indigo-600 border-2 ring-4 ring-indigo-600/40",
  },
  service: {
    label: "Core Service",
    icon: Database,
    accentText: "text-amber-700",
    headerBg: "bg-amber-50/45",
    selectedBorder: "border-amber-600 border-2 ring-4 ring-amber-600/40",
  },
  display: {
    label: "Display State",
    icon: MonitorCheck,
    accentText: "text-emerald-700",
    headerBg: "bg-emerald-50/45",
    selectedBorder: "border-emerald-600 border-2 ring-4 ring-emerald-600/40",
  },
  error: {
    label: "Error State",
    icon: AlertTriangle,
    accentText: "text-red-700",
    headerBg: "bg-red-50/60",
    selectedBorder: "border-red-600 border-2 ring-4 ring-red-600/40",
  },
};

function BankingWorkflowNodeComponent({
  data,
  selected,
  sourcePosition = Position.Right,
  targetPosition = Position.Left,
}: NodeProps & { data: FlowNodeData }) {
  const { spec, isSimActive, isSimVisited, isDimmed } = data;
  const meta = NODE_TYPE_META[spec.type];
  const Icon = meta.icon;

  const summarySegments: string[] = [];
  if (spec.payload) summarySegments.push("Payload");
  if (spec.response) summarySegments.push("Response");
  if (spec.parsingRules.length > 0) {
    summarySegments.push(
      `${spec.parsingRules.length} ${spec.parsingRules.length === 1 ? "mapping" : "mappings"}`,
    );
  }
  if (spec.displayRules.length > 0) {
    summarySegments.push(
      `${spec.displayRules.length} ${spec.displayRules.length === 1 ? "UI rule" : "UI rules"}`,
    );
  }
  if (spec.errorCases.length > 0) {
    summarySegments.push(
      `${spec.errorCases.length} ${spec.errorCases.length === 1 ? "error" : "errors"}`,
    );
  }

  let borderClass = "border-slate-200 hover:border-slate-300";
  if (isSimActive) {
    borderClass =
      spec.type === "error"
        ? "border-red-600 ring-2 ring-red-600/25 shadow-md"
        : "border-blue-600 ring-2 ring-blue-600/25 shadow-md";
  } else if (selected) {
    borderClass = meta.selectedBorder;
  } else if (isSimVisited) {
    borderClass = "border-slate-400";
  }

  return (
    <div
      className={`w-[300px] rounded-xl border bg-white text-left transition-all duration-150 shadow-xs ${borderClass} ${
        isDimmed ? "opacity-35" : "opacity-100"
      }`}
    >
      <Handle
        type="target"
        position={targetPosition}
        className="!w-2.5 !h-2.5 !bg-slate-400 !border-2 !border-white"
      />

      {spec.filePath && (
        <div
          className={`flex items-center justify-center px-3.5 py-2 border-b border-slate-100 rounded-t-[11px] ${meta.headerBg}`}
        >
          <span
            className={`text-[11px] font-mono tabular-nums truncate ${meta.accentText}`}
          >
            {spec.filePath}
          </span>
        </div>
      )}

      {/* Quiet typographic header */}
      <div
        className={`flex items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-100 rounded-t-[11px] ${meta.headerBg}`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon className={`w-3.5 h-3.5 shrink-0 ${meta.accentText}`} />
          <span
            className={`text-[11px] font-semibold tracking-tight truncate ${meta.accentText}`}
          >
            {meta.label}
          </span>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-500 truncate max-w-[110px]">
          {spec.id}
        </span>
      </div>

      {/* Body */}
      <div className="px-3.5 py-2.5 space-y-2">
        <div className="text-sm font-semibold text-slate-900 leading-snug truncate font-display">
          {spec.title}
        </div>

        {spec.endpoint && (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-50 border border-slate-200/80 font-mono text-[11px] text-slate-800 truncate tabular-nums">
            {spec.method && (
              <span className="font-semibold text-blue-700 shrink-0">
                {spec.method}
              </span>
            )}
            <span className="truncate">{spec.endpoint}</span>
          </div>
        )}

        {spec.summary && (
          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
            {spec.summary}
          </p>
        )}

        {summarySegments.length > 0 && (
          <div className="pt-1 border-t border-slate-100 flex items-center gap-1.5 flex-wrap text-[11px] text-slate-500 tabular-nums">
            {summarySegments.map((seg, i) => (
              <span key={seg} className="inline-flex items-center gap-1.5">
                {i > 0 && (
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                )}
                <span
                  className={
                    seg.includes("error") ? "text-red-700 font-medium" : ""
                  }
                >
                  {seg}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={sourcePosition}
        className="!w-2.5 !h-2.5 !bg-slate-500 !border-2 !border-white"
      />
    </div>
  );
}

export const BankingWorkflowNode = memo(BankingWorkflowNodeComponent);
