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
  simStepLabel?: string | null;
  onSimPrev: () => void;
  onSimNext: () => void;
  onSimStop: () => void;
  onDropMarkdownFile: (file: File) => void;
  isDark: boolean;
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
  simStepLabel,
  onSimPrev,
  onSimNext,
  onSimStop,
  onDropMarkdownFile,
  isDark,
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
            ? { ...edge.style, strokeWidth: 3, opacity: 1 }
            : edge.style,
        };
      }),
    );
  }, [edges, setRfEdges]);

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
        className="h-full w-full flex flex-col items-center justify-center bg-[#F6F7F5] dark:bg-[#111315] p-8 text-center"
      >
        <div className="max-w-md border border-dashed border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] rounded-lg p-8 space-y-3">
          <div className="mx-auto w-10 h-10 rounded-md bg-[#EDEFEA] dark:bg-[#21252B] flex items-center justify-center text-[#5B645E] dark:text-[#8E96A0]">
            <FileUp className="w-5 h-5" />
          </div>
          <h3 className="text-base font-semibold text-[#141917] dark:text-[#EAECEF]">
            No workflow nodes defined
          </h3>
          <p className="text-sm text-[#5B645E] dark:text-[#8E96A0] leading-relaxed">
            Drop a{" "}
            <code className="font-mono text-xs bg-[#EDEFEA] dark:bg-[#21252B] text-[#141917] dark:text-[#EAECEF] px-1.5 py-0.5 rounded">
              .md
            </code>{" "}
            specification file here or add{" "}
            <code className="font-mono text-xs bg-[#EDEFEA] dark:bg-[#21252B] text-[#141917] dark:text-[#EAECEF] px-1.5 py-0.5 rounded">
              ## Node: id
            </code>{" "}
            blocks in the editor.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className="h-full w-full relative bg-[#F6F7F5] dark:bg-[#111315]"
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
          defaultEdgeOptions={{ type: "smart" }}
          colorMode={isDark ? "dark" : "light"}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={22}
            size={1.2}
            color={isDark ? "#252A32" : "#D4D8D1"}
          />
          <Controls showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            bgColor={isDark ? "#181B1F" : "#FFFFFF"}
            maskColor={
              isDark ? "rgba(17, 19, 21, 0.72)" : "rgba(246, 247, 245, 0.72)"
            }
            nodeColor={(n) => {
              const d = n.data as FlowNodeData | undefined;
              const t = d?.spec?.type;
              if (t === "error") return isDark ? "#F06469" : "#C2272D";
              if (t === "endpoint") return isDark ? "#5CA3FF" : "#0F52BA";
              if (t === "parser") return isDark ? "#A393D6" : "#5B4B8A";
              if (t === "display") return isDark ? "#48B884" : "#157347";
              if (t === "service") return isDark ? "#E2A23B" : "#A86400";
              return isDark ? "#6E7681" : "#5B645E";
            }}
          />

          {/* Quiet Drafting Legend */}
          <Panel position="bottom-left" className="!m-3">
            <div className="bg-white/95 dark:bg-[#181B1F]/95 border border-[#D9DDD6] dark:border-[#2D323B] rounded-md px-3 py-1.5 flex items-center gap-4 text-[11px] text-[#5B645E] dark:text-[#8E96A0]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3.5 h-0.5 bg-[#0F52BA] dark:bg-[#5CA3FF] inline-block" />
                Data flow
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3.5 h-0.5 bg-[#157347] dark:bg-[#48B884] inline-block" />
                Success
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3.5 h-0.5 border-t-2 border-dashed border-[#C2272D] dark:border-[#F06469] inline-block" />
                Error path
              </span>
            </div>
          </Panel>

          {simScenarioName && (
            <Panel position="top-center" className="!mt-3">
              <div className="bg-white dark:bg-[#181B1F] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md px-3.5 py-2 flex items-center gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-semibold text-[#141917] dark:text-[#EAECEF] whitespace-nowrap truncate max-w-[260px]">
                    {simScenarioName}
                  </span>
                  <span className="font-mono tabular-nums text-[#5B645E] dark:text-[#8E96A0] whitespace-nowrap">
                    {simStepIndex + 1} / {simStepTotal}
                  </span>
                  {simStepLabel && (
                    <span className="text-[#5B645E] dark:text-[#8E96A0] truncate max-w-[180px] hidden sm:inline">
                      {simStepLabel}
                    </span>
                  )}
                </div>
                <div className="h-4 w-px bg-[#D9DDD6] dark:bg-[#2D323B]" />
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onSimPrev}
                    disabled={simStepIndex <= 0}
                    className="p-1 rounded border border-[#D9DDD6] dark:border-[#2D323B] text-[#141917] dark:text-[#EAECEF] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    aria-label="Previous simulation step"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onSimNext}
                    disabled={simStepIndex >= simStepTotal - 1}
                    className="p-1 rounded border border-[#D9DDD6] dark:border-[#2D323B] text-[#141917] dark:text-[#EAECEF] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    aria-label="Next simulation step"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onSimStop}
                    className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#141917] dark:bg-[#EAECEF] text-white dark:text-[#111315] hover:opacity-90 font-medium whitespace-nowrap transition-opacity"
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
