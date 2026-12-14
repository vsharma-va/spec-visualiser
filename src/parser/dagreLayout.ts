import dagre from "@dagrejs/dagre";
import { Edge, MarkerType, Node, Position } from "@xyflow/react";
import {
  LayoutDirection,
  WorkflowEdgeSpec,
  WorkflowNodeSpec,
} from "../types/workflow";
import {
  buildEdgeDiffKey,
  WorkflowDiff,
} from "../features/manualEdit/markdownDiff";

const NODE_WIDTH = 288;
const NODE_BASE_HEIGHT = 104;

function estimateNodeHeight(node: WorkflowNodeSpec): number {
  let height = NODE_BASE_HEIGHT;
  if (node.endpoint) height += 28;
  if (node.summary && !node.endpoint) height += 20;
  if (node.errorCases.length > 0) height += 20;
  return height;
}

export interface FlowNodeData extends Record<string, unknown> {
  spec: WorkflowNodeSpec;
  isSimActive: boolean;
  isSimVisited: boolean;
  isDimmed: boolean;
  changeStatus?: "added" | "modified";
}

export function buildLayoutGraph(
  specs: WorkflowNodeSpec[],
  edgeSpecs: WorkflowEdgeSpec[],
  direction: LayoutDirection,
  simActiveNodeId: string | null,
  simVisitedNodeIds: Set<string>,
  simVisitedEdgeIds: Set<string>,
  pathFilter: "all" | "happy" | "error",
  isDark = false,
  workflowDiff: WorkflowDiff | null = null,
): { nodes: Node<FlowNodeData>[]; edges: Edge[] } {
  const filteredEdges = edgeSpecs.filter((edge) => {
    if (pathFilter === "happy") return edge.kind !== "error";
    if (pathFilter === "error") return edge.kind === "error";
    return true;
  });

  // If filtering to error paths, keep nodes involved in error edges (plus their direct source)
  const visibleNodeIds = new Set<string>();
  if (pathFilter === "all") {
    specs.forEach((s) => visibleNodeIds.add(s.id));
  } else {
    filteredEdges.forEach((e) => {
      visibleNodeIds.add(e.source);
      visibleNodeIds.add(e.target);
    });
    // Fallback if filter matched nothing: show all nodes
    if (visibleNodeIds.size === 0) {
      specs.forEach((s) => visibleNodeIds.add(s.id));
    }
  }

  const visibleSpecs = specs.filter((s) => visibleNodeIds.has(s.id));

  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({
    rankdir: direction,
    nodesep: direction === "LR" ? 48 : 56,
    ranksep: direction === "LR" ? 96 : 84,
    marginx: 32,
    marginy: 32,
  });

  for (const node of visibleSpecs) {
    dagreGraph.setNode(node.id, {
      width: NODE_WIDTH,
      height: estimateNodeHeight(node),
    });
  }

  for (const edge of filteredEdges) {
    if (visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)) {
      dagreGraph.setEdge(edge.source, edge.target, {
        label: edge.label,
        labelpos: "c",
        width: edge.label.length * 8 + 20,
        height: 32,
      });
    }
  }

  dagre.layout(dagreGraph);

  const isSimulationRunning = simActiveNodeId !== null;

  const nodes: Node<FlowNodeData>[] = visibleSpecs.map((spec) => {
    const pos = dagreGraph.node(spec.id);
    const height = estimateNodeHeight(spec);
    const isSimActive = simActiveNodeId === spec.id;
    const isSimVisited = simVisitedNodeIds.has(spec.id);
    let changeStatus: "added" | "modified" | undefined;
    if (workflowDiff?.addedNodeIds.has(spec.id)) {
      changeStatus = "added";
    } else if (workflowDiff?.modifiedNodeIds.has(spec.id)) {
      changeStatus = "modified";
    }

    return {
      id: spec.id,
      type: "bankingNode",
      position: {
        x: (pos?.x ?? 0) - NODE_WIDTH / 2,
        y: (pos?.y ?? 0) - height / 2,
      },
      sourcePosition: direction === "LR" ? Position.Right : Position.Bottom,
      targetPosition: direction === "LR" ? Position.Left : Position.Top,
      data: {
        spec,
        isSimActive,
        isSimVisited,
        isDimmed: isSimulationRunning && !isSimActive && !isSimVisited,
        changeStatus,
      },
    };
  });

  const edges: Edge[] = filteredEdges.map((edge) => {
    const isError = edge.kind === "error";
    const isSuccess = edge.kind === "success";
    const isAsync = edge.kind === "async";
    const isHighlighted = simVisitedEdgeIds.has(edge.id);
    const edgeKey = buildEdgeDiffKey(edge.source, edge.target);
    const isDiffAdded = Boolean(workflowDiff?.addedEdgeKeys.has(edgeKey));
    const isDiffModified = Boolean(workflowDiff?.modifiedEdgeKeys.has(edgeKey));

    const strokeColor = isDiffAdded
      ? isDark
        ? "#48B884"
        : "#157347"
      : isDiffModified
        ? isDark
          ? "#E2A23B"
          : "#A86400"
        : isDark
          ? isError
            ? "#F06469"
            : isSuccess
              ? "#48B884"
              : isAsync
                ? "#E2A23B"
                : "#5CA3FF"
          : isError
            ? "#C2272D"
            : isSuccess
              ? "#157347"
              : isAsync
                ? "#A86400"
                : "#0F52BA";

    const labelFill = isDiffAdded
      ? isDark
        ? "#8EDCB6"
        : "#105534"
      : isDiffModified
        ? isDark
          ? "#F2C678"
          : "#7D4A00"
        : isDark
          ? isError
            ? "#F8A5A8"
            : isSuccess
              ? "#8EDCB6"
              : isAsync
                ? "#F2C678"
                : "#D6DCE5"
          : isError
            ? "#931B20"
            : isSuccess
              ? "#105534"
              : isAsync
                ? "#7D4A00"
                : "#141917";

    const labelBgFill = isDiffAdded
      ? isDark
        ? "#12261E"
        : "#EFF8F3"
      : isDiffModified
        ? isDark
          ? "#281F12"
          : "#FCF6EB"
        : isDark
          ? isError
            ? "#2A1517"
            : isSuccess
              ? "#12261E"
              : isAsync
                ? "#281F12"
                : "#181B1F"
          : isError
            ? "#FDF2F2"
            : isSuccess
              ? "#EFF8F3"
              : isAsync
                ? "#FCF6EB"
                : "#FFFFFF";

    const labelBorderStroke = isDiffAdded
      ? isDark
        ? "#234C3A"
        : "#BEE0CD"
      : isDiffModified
        ? isDark
          ? "#57401B"
          : "#EBD3A4"
        : isDark
          ? isError
            ? "#5C2629"
            : isSuccess
              ? "#234C3A"
              : isAsync
                ? "#57401B"
                : "#2D323B"
          : isError
            ? "#F2C6C8"
            : isSuccess
              ? "#BEE0CD"
              : isAsync
                ? "#EBD3A4"
                : "#D9DDD6";

    const opacity =
      isSimulationRunning && !isHighlighted ? 0.22 : isError ? 0.94 : 0.88;

    const strokeWidth = isHighlighted
      ? 3
      : isDiffAdded || isDiffModified
        ? 2.4
        : 1.6;

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.label,
      animated: isHighlighted || isAsync,
      data: {
        spec: edge,
        changeStatus: isDiffAdded
          ? "added"
          : isDiffModified
            ? "modified"
            : undefined,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 15,
        height: 15,
        color: strokeColor,
      },
      style: {
        stroke: strokeColor,
        strokeWidth,
        strokeDasharray: isError ? "6 4" : isAsync ? "4 4" : undefined,
        opacity,
      },
      labelStyle: {
        fill: labelFill,
        fontSize: 11,
        fontWeight: isDiffAdded || isDiffModified ? 600 : 500,
        fontFamily: "Public Sans, sans-serif",
      },
      labelBgStyle: {
        fill: labelBgFill,
        fillOpacity: 0.96,
        stroke: labelBorderStroke,
        strokeWidth: 1,
      },
      labelBgPadding: [7, 3] as [number, number],
    };
  });

  return { nodes, edges };
}
