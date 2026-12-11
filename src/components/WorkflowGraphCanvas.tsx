import { useEffect, useMemo, useRef } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Edge,
  MiniMap,
  Node,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import { ChevronLeft, ChevronRight, FileUp, Square } from "lucide-react";
import {
  SmartEdgeProvider,
  createSmartEdge,
} from "@tisoap/react-flow-smart-edge";
import { FlowNodeData } from "../parser/dagreLayout";
import { LayoutDirection } from "../types/workflow";
import { BankingWorkflowNode } from "./BankingWorkflowNode";

const nodeTypes = {
  bankingNode: BankingWorkflowNode,
};

interface InnerCanvasProps {
  nodes: Node<FlowNodeData>[];
  edges: Edge[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  layoutVersion: number;
  direction: LayoutDirection;
  simScenarioName: string | null;
  simStepIndex: number;
  simStepTotal: number;
  onSimPrev: () => void;
  onSimNext: () => void;
  onSimStop: () => void;
  onDropMarkdownFile: (file: File) => void;
}

const edgeTypes = {
  smart: createSmartEdge("smoothstep"),
};

function InnerGraphCanvas({
  nodes,
  edges,
  selectedNodeId,
  selectedEdgeId,
  onSelectNode,
  onSelectEdge,
  layoutVersion,
  direction,
  simScenarioName,
  simStepIndex,
  simStepTotal,
  onSimPrev,
  onSimNext,
  onSimStop,
  onDropMarkdownFile,
}: InnerCanvasProps) {
  const { fitView } = useReactFlow();
  const [rfNodes, setRfNodes, onNodesChange] =
    useNodesState<Node<FlowNodeData>>(nodes);
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState(edges);

  const selectedNodeIdRef = useRef(selectedNodeId);
  const selectedEdgeIdRef = useRef(selectedEdgeId);
  selectedNodeIdRef.current = selectedNodeId;
  selectedEdgeIdRef.current = selectedEdgeId;

  const baseEdgesById = useMemo(
    () => new Map(edges.map((edge) => [edge.id, edge])),
    [edges],
  );

  // Sync internal React Flow state only when Dagre layout/data props change
  useEffect(() => {
    const activeNodeId = selectedNodeIdRef.current;
    setRfNodes(
      nodes.map((node) => ({
        ...node,
        selected: node.id === activeNodeId,
      })),
    );
  }, [nodes, setRfNodes]);

  useEffect(() => {
    const activeEdgeId = selectedEdgeIdRef.current;
    setRfEdges(
      edges.map((edge) => {
        const isSelected = edge.id === activeEdgeId;
        return {
          ...edge,
          style: isSelected
            ? { ...edge.style, strokeWidth: 20, opacity: 1 }
            : edge.style,
        };
      }),
    );
  }, [edges, setRfEdges]);

  // Update only nodes/edges whose selection state actually changed (preserves object identity & dragged positions)
  useEffect(() => {
    setRfNodes((prev) => {
      let changed = false;
      const next = prev.map((node) => {
        const shouldSelect = node.id === selectedNodeId;
        if (Boolean(node.selected) === shouldSelect) {
          return node;
        }
        changed = true;
        return { ...node, selected: shouldSelect };
      });
      return changed ? next : prev;
    });
  }, [selectedNodeId, setRfNodes]);

  useEffect(() => {
    setRfEdges((prev) => {
      let changed = false;
      const next = prev.map((edge) => {
        const shouldSelect = edge.id === selectedEdgeId;
        if (Boolean(edge.selected) === shouldSelect) {
          return edge;
        }
        changed = true;
        const baseStyle = baseEdgesById.get(edge.id)?.style;
        return {
          ...edge,
          selected: shouldSelect,
          style: shouldSelect
            ? { ...baseStyle, strokeWidth: 3, opacity: 1 }
            : baseStyle,
        };
      });
      return changed ? next : prev;
    });
  }, [selectedEdgeId, baseEdgesById, setRfEdges]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fitView({ padding: 0.18, duration: 220 });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [fitView, layoutVersion, direction]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files?.[0];
    if (
      file &&
      (file.name.endsWith(".md") ||
        file.type.includes("markdown") ||
        file.type.includes("text"))
    ) {
      onDropMarkdownFile(file);
    }
  };

  if (rfNodes.length === 0 && nodes.length === 0) {
    return (
      <div
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className="h-full w-full flex flex-col items-center justify-center bg-slate-50 p-8 text-center"
      >
        <div className="max-w-md border border-dashed border-slate-300 bg-white rounded-xl p-8 space-y-3">
          <div className="mx-auto w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
            <FileUp className="w-5 h-5" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            No workflow nodes parsed yet
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Drop a{" "}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
              .md
            </code>{" "}
            specification file here or add{" "}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
              ## Node: id
            </code>{" "}
            blocks in the Markdown editor.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className="h-full w-full relative bg-slate-50"
    >
      <SmartEdgeProvider nodes={rfNodes}>
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          onNodeClick={(_, node) => onSelectNode(node.id)}
          onEdgeClick={(_, edge) => onSelectEdge(edge.id)}
          onPaneClick={() => {
            onSelectNode(null);
            onSelectEdge(null);
          }}
          fitView
          fitViewOptions={{ padding: 0.18 }}
          minZoom={0.25}
          maxZoom={1.75}
          proOptions={{ hideAttribution: true }}
          edgeTypes={edgeTypes}
          defaultEdgeOptions={{ type: 'smart' }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1.25}
            color="#2b2b2b"
          />
          <Controls showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            nodeColor={(n) => {
              const d = n.data as FlowNodeData | undefined;
              const t = d?.spec?.type;
              if (t === "error") return "#DC2626";
              if (t === "endpoint") return "#2563EB";
              if (t === "parser") return "#4F46E5";
              if (t === "display") return "#16A34A";
              if (t === "service") return "#D97706";
              return "#475569";
            }}
          />

          {/* Legend & Simulation Controls */}
          <Panel position="bottom-left" className="!m-3">
            <div className="bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg px-3 py-2 shadow-xs flex items-center gap-4 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-4 h-0.5 bg-slate-700 inline-block" />
                Data flow
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-4 h-0.5 bg-emerald-600 inline-block" />
                2xx Response
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-red-600 inline-block" />
                4xx/5xx Error
              </span>
            </div>
          </Panel>

          {simScenarioName && (
            <Panel position="top-center" className="!mt-3">
              <div className="bg-white border border-slate-300 rounded-lg shadow-sm px-3.5 py-2 flex items-center gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900 whitespace-nowrap">
                    {simScenarioName}
                  </span>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    Step {simStepIndex + 1} of {simStepTotal}
                  </span>
                </div>
                <div className="h-4 w-px bg-slate-200" />
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onSimPrev}
                    disabled={simStepIndex <= 0}
                    className="p-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    aria-label="Previous simulation step"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onSimNext}
                    disabled={simStepIndex >= simStepTotal - 1}
                    className="p-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    aria-label="Next simulation step"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onSimStop}
                    className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 text-white hover:bg-slate-800 font-medium whitespace-nowrap transition-colors"
                  >
                    <Square className="w-3 h-3" />
                    Stop
                  </button>
                </div>
              </div>
            </Panel>
          )}
        </ReactFlow>
      </SmartEdgeProvider>
    </div>
  );
}

export function WorkflowGraphCanvas(props: InnerCanvasProps) {
  return (
    <ReactFlowProvider>
      <InnerGraphCanvas {...props} />
    </ReactFlowProvider>
  );
}
