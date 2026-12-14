import { useEffect, useMemo, useRef } from "react";
import {
  Background,
  BackgroundVariant,
  Connection,
  ConnectionLineType,
  ConnectionMode,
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
import { ChevronLeft, ChevronRight, FileUp, Plus, Square } from "lucide-react";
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
  onOpenRadialMenu?: (anchor: { x: number; y: number }) => void;
  onConnectNodes?: (connection: { source: string; target: string }) => void;
  hasHighlightChanges?: boolean;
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
  onOpenRadialMenu,
  onConnectNodes,
  hasHighlightChanges = false,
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

  const canvasWrapperRef = useRef<HTMLDivElement>(null);
  const middleClickStartRef = useRef<{
    x: number;
    y: number;
    opened: boolean;
  } | null>(null);

  const isInteractiveTarget = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        "button, input, textarea, select, a, .react-flow__controls, .react-flow__minimap",
      ),
    );
  };

  const openRadialAt = (x: number, y: number) => {
    onOpenRadialMenu?.({ x, y });
  };

  const handleMiddleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 1 || !onOpenRadialMenu) return;
    if (isInteractiveTarget(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    middleClickStartRef.current = { x: e.clientX, y: e.clientY, opened: false };
  };

  const handleMiddleMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 1 || !onOpenRadialMenu) return;
    const start = middleClickStartRef.current;
    middleClickStartRef.current = null;
    if (!start || start.opened) return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (moved < 8) {
      e.preventDefault();
      e.stopPropagation();
      openRadialAt(e.clientX, e.clientY);
    }
  };

  const handleAuxClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 1 || !onOpenRadialMenu) return;
    if (isInteractiveTarget(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    const start = middleClickStartRef.current;
    if (start && !start.opened) {
      start.opened = true;
      middleClickStartRef.current = null;
      openRadialAt(e.clientX, e.clientY);
    }
  };

  const handleOpenCenteredRadial = () => {
    if (!onOpenRadialMenu) return;
    const rect = canvasWrapperRef.current?.getBoundingClientRect();
    if (rect) {
      openRadialAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
    } else {
      openRadialAt(window.innerWidth / 2, window.innerHeight / 2);
    }
  };

  const handleConnect = (connection: Connection) => {
    if (!onConnectNodes) return;
    if (!connection.source || !connection.target) return;
    if (connection.source === connection.target) return;
    onConnectNodes({
      source: connection.source,
      target: connection.target,
    });
  };

  if (rfNodes.length === 0 && nodes.length === 0) {
    return (
      <div
        ref={canvasWrapperRef}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onMouseDownCapture={handleMiddleMouseDown}
        onMouseUpCapture={handleMiddleMouseUp}
        onAuxClick={handleAuxClick}
        className="h-full w-full flex flex-col items-center justify-center bg-[#F6F7F5] dark:bg-[#111315] p-8 text-center"
      >
        <div className="max-w-md border border-dashed border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] rounded-lg p-8 space-y-4">
          <div className="mx-auto w-10 h-10 rounded-md bg-[#EDEFEA] dark:bg-[#21252B] flex items-center justify-center text-[#5B645E] dark:text-[#8E96A0]">
            <FileUp className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h3 className="text-base font-semibold text-[#141917] dark:text-[#EAECEF]">
              No workflow nodes defined
            </h3>
            <p className="text-sm text-[#5B645E] dark:text-[#8E96A0] leading-relaxed">
              Drop a{" "}
              <code className="font-mono text-xs bg-[#EDEFEA] dark:bg-[#21252B] text-[#141917] dark:text-[#EAECEF] px-1.5 py-0.5 rounded">
                .md
              </code>{" "}
              file here, middle-click to open the node menu, or add{" "}
              <code className="font-mono text-xs bg-[#EDEFEA] dark:bg-[#21252B] text-[#141917] dark:text-[#EAECEF] px-1.5 py-0.5 rounded">
                ## Node: id
              </code>{" "}
              blocks in the editor.
            </p>
          </div>
          {onOpenRadialMenu && (
            <button
              type="button"
              onClick={handleOpenCenteredRadial}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#0F52BA] dark:bg-[#4C9AFF] text-white dark:text-[#111315] text-xs font-medium hover:opacity-90 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Node
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={canvasWrapperRef}
      data-testid="workflow-canvas-surface"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onMouseDownCapture={handleMiddleMouseDown}
      onMouseUpCapture={handleMiddleMouseUp}
      onAuxClick={handleAuxClick}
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
          onConnect={onConnectNodes ? handleConnect : undefined}
          nodesConnectable={Boolean(onConnectNodes)}
          connectionMode={ConnectionMode.Loose}
          connectionLineType={ConnectionLineType.SmoothStep}
          connectionLineStyle={{
            stroke: isDark ? "#5CA3FF" : "#0F52BA",
            strokeWidth: 2,
          }}
          panOnDrag={[0, 2]}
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
              if (d?.changeStatus === "added") return isDark ? "#48B884" : "#157347";
              if (d?.changeStatus === "modified") return isDark ? "#E2A23B" : "#A86400";
              const t = d?.spec?.type;
              if (t === "error") return isDark ? "#F06469" : "#C2272D";
              if (t === "endpoint") return isDark ? "#5CA3FF" : "#0F52BA";
              if (t === "parser") return isDark ? "#A393D6" : "#5B4B8A";
              if (t === "display") return isDark ? "#48B884" : "#157347";
              if (t === "service") return isDark ? "#E2A23B" : "#A86400";
              return isDark ? "#6E7681" : "#5B645E";
            }}
          />

          {/* Quiet Drafting Legend (centered between Controls and MiniMap) */}
          <Panel position="bottom-center" className="!m-3">
            <div className="bg-white/95 dark:bg-[#181B1F]/95 border border-[#D9DDD6] dark:border-[#2D323B] rounded-md px-3 py-1.5 flex items-center gap-3.5 text-[11px] text-[#5B645E] dark:text-[#8E96A0]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3 h-0.5 bg-[#0F52BA] dark:bg-[#5CA3FF] inline-block" />
                Data flow
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3 h-0.5 bg-[#157347] dark:bg-[#48B884] inline-block" />
                Success
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#C2272D] dark:border-[#F06469] inline-block" />
                Error path
              </span>
              {hasHighlightChanges && (
                <>
                  <span
                    className="h-3 w-px bg-[#D9DDD6] dark:bg-[#2D323B]"
                    aria-hidden="true"
                  />
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#157347] dark:text-[#48B884] font-medium">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#157347] dark:bg-[#48B884] inline-block" />
                    Added
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#A86400] dark:text-[#E2A23B] font-medium">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#A86400] dark:bg-[#E2A23B] inline-block" />
                    Edited
                  </span>
                </>
              )}
            </div>
          </Panel>

          {/* Unobtrusive Add-Node Control & Gesture Hint */}
          {onOpenRadialMenu && !simScenarioName && (
            <Panel position="top-center" className="!mt-3">
              <div className="bg-white/95 dark:bg-[#181B1F]/95 border border-[#D9DDD6] dark:border-[#2D323B] rounded-md px-2.5 py-1 flex items-center gap-2.5 text-[11px]">
                <button
                  type="button"
                  onClick={handleOpenCenteredRadial}
                  aria-label="Open add node radial menu"
                  title="Middle-click anywhere on canvas to open radial menu"
                  className="inline-flex items-center gap-1 font-medium text-[#0F52BA] dark:text-[#5CA3FF] hover:underline whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add node
                </button>
                <span
                  className="h-3 w-px bg-[#D9DDD6] dark:bg-[#2D323B] hidden sm:inline-block"
                  aria-hidden="true"
                />
                <span className="text-[#5B645E] dark:text-[#8E96A0] hidden sm:inline whitespace-nowrap">
                  Middle-click to add · Drag handles to connect
                </span>
              </div>
            </Panel>
          )}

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
