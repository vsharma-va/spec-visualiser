import { memo } from "react";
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
    selectedBorder: string;
  }
> = {
  ui: {
    label: "Interface",
    icon: LayoutGrid,
    accentText: "text-[#5B645E] dark:text-[#8E96A0]",
    selectedBorder:
      "border-[#0F52BA] dark:border-[#5CA3FF] ring-2 ring-[#0F52BA]/20 dark:ring-[#5CA3FF]/25",
  },
  endpoint: {
    label: "API Endpoint",
    icon: Server,
    accentText: "text-[#0F52BA] dark:text-[#5CA3FF]",
    selectedBorder:
      "border-[#0F52BA] dark:border-[#5CA3FF] ring-2 ring-[#0F52BA]/20 dark:ring-[#5CA3FF]/25",
  },
  parser: {
    label: "Parser",
    icon: ArrowRightLeft,
    accentText: "text-[#5B4B8A] dark:text-[#A393D6]",
    selectedBorder:
      "border-[#5B4B8A] dark:border-[#A393D6] ring-2 ring-[#5B4B8A]/20 dark:ring-[#A393D6]/25",
  },
  service: {
    label: "Core Service",
    icon: Database,
    accentText: "text-[#A86400] dark:text-[#E2A23B]",
    selectedBorder:
      "border-[#A86400] dark:border-[#E2A23B] ring-2 ring-[#A86400]/20 dark:ring-[#E2A23B]/25",
  },
  display: {
    label: "Display State",
    icon: MonitorCheck,
    accentText: "text-[#157347] dark:text-[#48B884]",
    selectedBorder:
      "border-[#157347] dark:border-[#48B884] ring-2 ring-[#157347]/20 dark:ring-[#48B884]/25",
  },
  error: {
    label: "Error State",
    icon: AlertTriangle,
    accentText: "text-[#C2272D] dark:text-[#F06469]",
    selectedBorder:
      "border-[#C2272D] dark:border-[#F06469] ring-2 ring-[#C2272D]/20 dark:ring-[#F06469]/25",
  },
};

function BankingWorkflowNodeComponent({
  data,
  selected,
  sourcePosition = Position.Right,
  targetPosition = Position.Left,
}: NodeProps & { data: FlowNodeData }) {
  const { spec, isSimActive, isSimVisited, isDimmed, changeStatus } = data;
  const meta = NODE_TYPE_META[spec.type];
  const Icon = meta.icon;

  let borderClass =
    "border-[#D9DDD6] dark:border-[#2D323B] hover:border-[#AEB5AA] dark:hover:border-[#464E5C]";
  if (isSimActive) {
    borderClass =
      spec.type === "error"
        ? "border-[#C2272D] dark:border-[#F06469] ring-2 ring-[#C2272D]/25 dark:ring-[#F06469]/30"
        : "border-[#0F52BA] dark:border-[#5CA3FF] ring-2 ring-[#0F52BA]/25 dark:ring-[#5CA3FF]/30";
  } else if (selected) {
    borderClass = meta.selectedBorder;
  } else if (changeStatus === "added") {
    borderClass =
      "border-[#157347] dark:border-[#48B884] ring-2 ring-[#157347]/20 dark:ring-[#48B884]/25 bg-[#F4FBF6] dark:bg-[#13221B]";
  } else if (changeStatus === "modified") {
    borderClass =
      "border-[#A86400] dark:border-[#E2A23B] ring-2 ring-[#A86400]/20 dark:ring-[#E2A23B]/25 bg-[#FFFBF2] dark:bg-[#211C13]";
  } else if (isSimVisited) {
    borderClass = "border-[#8E96A0] dark:border-[#565E6B]";
  }

  const baseBgClass =
    changeStatus === "added" || changeStatus === "modified"
      ? ""
      : "bg-white dark:bg-[#181B1F]";

  return (
    <div
      data-change-status={changeStatus}
      className={`w-[288px] rounded-lg border text-left transition-colors duration-150 ${baseBgClass} ${borderClass} ${
        isDimmed ? "opacity-30" : "opacity-100"
      }`}
    >
      <Handle
        type="target"
        position={targetPosition}
        isConnectable={true}
        title="Drop connection here"
        className="!w-3 !h-3 !bg-[#8E96A0] dark:!bg-[#6E7681] !border-2 !border-white dark:!border-[#181B1F] transition-transform duration-150 hover:!scale-125 hover:!bg-[#0F52BA] dark:hover:!bg-[#5CA3FF]"
      />

      <div className="px-4 py-3.5 space-y-2">
        {/* Level 1: Quiet role indicator + diff tag or path */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap ${meta.accentText}`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            {meta.label}
          </span>
          {changeStatus ? (
            <span
              className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${
                changeStatus === "added"
                  ? "bg-[#157347] dark:bg-[#2F9E68] text-white"
                  : "bg-[#A86400] dark:bg-[#C68A1E] text-white"
              }`}
            >
              {changeStatus === "added" ? "Added" : "Edited"}
            </span>
          ) : (
            spec.filePath && (
              <span className="text-[11px] text-[#5B645E] dark:text-[#8E96A0] truncate max-w-[140px]">
                {spec.filePath}
              </span>
            )
          )}
        </div>

        {/* Level 2: Primary anchor title */}
        <div className="text-[15px] font-semibold text-[#141917] dark:text-[#EAECEF] leading-snug truncate font-display">
          {spec.title}
        </div>

        {/* Level 3: Single focused context */}
        {spec.endpoint ? (
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#F6F7F5] dark:bg-[#111315] border border-[#D9DDD6] dark:border-[#2D323B] font-mono text-[11px] text-[#141917] dark:text-[#D6DCE5] truncate tabular-nums">
            {spec.method && (
              <span className="font-semibold text-[#0F52BA] dark:text-[#5CA3FF] shrink-0">
                {spec.method}
              </span>
            )}
            <span className="truncate">{spec.endpoint}</span>
          </div>
        ) : (
          spec.summary && (
            <p className="text-xs text-[#5B645E] dark:text-[#8E96A0] leading-relaxed line-clamp-2">
              {spec.summary}
            </p>
          )
        )}

        {/* Quiet failure count indicator only when documented */}
        {spec.errorCases.length > 0 && (
          <div className="pt-1 text-[11px] font-medium text-[#C2272D] dark:text-[#F06469] tabular-nums">
            {spec.errorCases.length}{" "}
            {spec.errorCases.length === 1 ? "error path" : "error paths"}
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={sourcePosition}
        isConnectable={true}
        title="Drag to connect to another node"
        className="!w-3 !h-3 !bg-[#5B645E] dark:!bg-[#8E96A0] !border-2 !border-white dark:!border-[#181B1F] transition-transform duration-150 hover:!scale-125 hover:!bg-[#0F52BA] dark:hover:!bg-[#5CA3FF]"
      />
    </div>
  );
}

export const BankingWorkflowNode = memo(BankingWorkflowNodeComponent);
