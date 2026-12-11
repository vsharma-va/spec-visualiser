import dagre from "@dagrejs/dagre";
import { Edge, MarkerType, Node, Position } from "@xyflow/react";
import {
  LayoutDirection,
  WorkflowEdgeSpec,
  WorkflowNodeSpec,
} from "../types/workflow";

const NODE_WIDTH = 300;
const NODE_BASE_HEIGHT = 136;

function estimateNodeHeight(node: WorkflowNodeSpec): number {
  let height = NODE_BASE_HEIGHT;
  if (node.endpoint) height += 26;
  if (node.summary) height += 20;
  if (node.payload || node.response || node.parsingRules.length > 0) {
    height += 24;
  }
  return height;
}

export interface FlowNodeData extends Record<string, unknown> {
  spec: WorkflowNodeSpec;
  isSimActive: boolean;
  isSimVisited: boolean;
  isDimmed: boolean;
}

export function buildLayoutGraph(
  specs: WorkflowNodeSpec[],
  edgeSpecs: WorkflowEdgeSpec[],
  direction: LayoutDirection,
  simActiveNodeId: string | null,
  simVisitedNodeIds: Set<string>,
  simVisitedEdgeIds: Set<string>,
  pathFilter: "all" | "happy" | "error",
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
      },
    };
  });

  const edges: Edge[] = filteredEdges.map((edge) => {
    const isError = edge.kind === "error";
    const isSuccess = edge.kind === "success";
    const isAsync = edge.kind === "async";
    const isHighlighted = simVisitedEdgeIds.has(edge.id);

    const strokeColor = isError
      ? "#DC2626"
      : isSuccess
        ? "#16A34A"
        : isAsync
          ? "#D97706"
          : "#07f3f7";

    const opacity =
      isSimulationRunning && !isHighlighted ? 0.22 : isError ? 0.92 : 0.85;

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.label,
      animated: isHighlighted || isAsync,
      data: { spec: edge },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 16,
        height: 16,
        color: strokeColor,
      },
      style: {
        stroke: strokeColor,
        strokeWidth: isHighlighted ? 3.5 : 1.75,
        strokeDasharray: isError ? "6 4" : isAsync ? "4 4" : undefined,
        opacity,
      },
      labelStyle: {
        fill: isError ? "#991B1B" : isSuccess ? "#166534" : "#1E293B",
        fontSize: 11,
        fontWeight: 600,
        fontFamily: "JetBrains Mono, monospace",
      },
      labelBgStyle: {
        fill: isError ? "#FEF2F2" : isSuccess ? "#F0FDF4" : "#FFFFFF",
        fillOpacity: 0.96,
        stroke: isError ? "#FECACA" : isSuccess ? "#BBF7D0" : "#E2E8F0",
        strokeWidth: 1,
      },
      labelBgPadding: [6, 3] as [number, number],
    };
  });

  return { nodes, edges };
}
