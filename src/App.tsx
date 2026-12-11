import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownUp,
  ArrowLeftRight,
  Play,
  RotateCcw,
  Upload,
} from "lucide-react";
import { BANKING_PRESETS } from "./data/bankingPresets";
import { buildLayoutGraph } from "./parser/dagreLayout";
import { parseWorkflowMarkdown } from "./parser/markdownWorkflowParser";
import { LayoutDirection, ParsedWorkflow } from "./types/workflow";
import { MarkdownSpecEditor } from "./components/MarkdownSpecEditor";
import { NodeInspectorPanel } from "./components/NodeInspectorPanel";
import { SchemaGuideModal } from "./components/SchemaGuideModal";
import { WorkflowGraphCanvas } from "./components/WorkflowGraphCanvas";

type WorkspaceMode = "split" | "graph" | "editor";
type PathFilter = "all" | "happy" | "error";

interface SimulationPath {
  id: string;
  label: string;
  nodeIds: string[];
  edgeIds: string[];
}

const STORAGE_KEY_MD = "ledgerflow_spec_markdown_v1";
const STORAGE_KEY_FILENAME = "ledgerflow_spec_filename_v1";

function computeSimulationPaths(workflow: ParsedWorkflow): SimulationPath[] {
  const paths: SimulationPath[] = [];
  if (workflow.nodes.length === 0) return paths;

  const incomingCount = new Map<string, number>();
  workflow.nodes.forEach((n) => incomingCount.set(n.id, 0));
  workflow.edges.forEach((e) =>
    incomingCount.set(e.target, (incomingCount.get(e.target) ?? 0) + 1),
  );

  const rootNode =
    workflow.nodes.find((n) => (incomingCount.get(n.id) ?? 0) === 0) ??
    workflow.nodes[0];

  // 1. Happy Path BFS/DFS along non-error edges
  const happyNodeIds: string[] = [rootNode.id];
  const happyEdgeIds: string[] = [];
  const visitedHappy = new Set<string>([rootNode.id]);

  let currentId = rootNode.id;
  for (let i = 0; i < workflow.nodes.length; i++) {
    const nextEdge = workflow.edges.find(
      (e) =>
        e.source === currentId &&
        e.kind !== "error" &&
        !visitedHappy.has(e.target),
    );
    if (!nextEdge) break;
    happyEdgeIds.push(nextEdge.id);
    happyNodeIds.push(nextEdge.target);
    visitedHappy.add(nextEdge.target);
    currentId = nextEdge.target;
  }

  if (happyNodeIds.length > 1) {
    paths.push({
      id: "happy",
      label: "Happy Path (End-to-End)",
      nodeIds: happyNodeIds,
      edgeIds: happyEdgeIds,
    });
  }

  // 2. One path per error edge via shortest path from root
  const errorEdges = workflow.edges.filter((e) => e.kind === "error");
  for (const errEdge of errorEdges) {
    // BFS from rootNode to errEdge.source
    const parentEdge = new Map<string, { prev: string; edgeId: string }>();
    const queue: string[] = [rootNode.id];
    const seen = new Set<string>([rootNode.id]);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (curr === errEdge.source) break;
      for (const edge of workflow.edges) {
        if (
          edge.source === curr &&
          edge.kind !== "error" &&
          !seen.has(edge.target)
        ) {
          seen.add(edge.target);
          parentEdge.set(edge.target, { prev: curr, edgeId: edge.id });
          queue.push(edge.target);
        }
      }
    }

    const nodeSeq: string[] = [];
    const edgeSeq: string[] = [];
    let cursor = errEdge.source;
    const backtrackSafety = new Set<string>();
    while (
      cursor !== rootNode.id &&
      parentEdge.has(cursor) &&
      !backtrackSafety.has(cursor)
    ) {
      backtrackSafety.add(cursor);
      const step = parentEdge.get(cursor)!;
      nodeSeq.unshift(cursor);
      edgeSeq.unshift(step.edgeId);
      cursor = step.prev;
    }
    nodeSeq.unshift(rootNode.id);
    edgeSeq.push(errEdge.id);
    nodeSeq.push(errEdge.target);

    const targetNode = workflow.nodes.find((n) => n.id === errEdge.target);
    paths.push({
      id: `err_${errEdge.id}`,
      label: `Error: ${targetNode?.title ?? errEdge.label}`,
      nodeIds: nodeSeq,
      edgeIds: edgeSeq,
    });
  }

  return paths;
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activePresetId, setActivePresetId] = useState<string>(
    BANKING_PRESETS[0].id,
  );
  const [fileName, setFileName] = useState<string>(() => {
    return (
      localStorage.getItem(STORAGE_KEY_FILENAME) ?? BANKING_PRESETS[0].fileName
    );
  });
  const [markdown, setMarkdown] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEY_MD) ?? BANKING_PRESETS[0].markdown;
  });

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("split");
  const [pathFilter, setPathFilter] = useState<PathFilter>("all");
  const [directionOverride, setDirectionOverride] =
    useState<LayoutDirection | null>(null);
  const [layoutVersion, setLayoutVersion] = useState(1);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  // Simulation state
  const [activeSimPath, setActiveSimPath] = useState<SimulationPath | null>(
    null,
  );
  const [simStepIndex, setSimStepIndex] = useState(0);

  // Persist edits to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_MD, markdown);
    localStorage.setItem(STORAGE_KEY_FILENAME, fileName);
  }, [markdown, fileName]);

  const workflow = useMemo(() => parseWorkflowMarkdown(markdown), [markdown]);
  const effectiveDirection: LayoutDirection =
    directionOverride ?? workflow.metadata.direction;

  const simulationPaths = useMemo(
    () => computeSimulationPaths(workflow),
    [workflow],
  );

  // Stop simulation if markdown changes invalidate current path
  useEffect(() => {
    if (activeSimPath) {
      const firstMissing = activeSimPath.nodeIds.some(
        (id) => !workflow.nodes.some((n) => n.id === id),
      );
      if (firstMissing) {
        setActiveSimPath(null);
        setSimStepIndex(0);
      }
    }
  }, [workflow, activeSimPath]);

  const simActiveNodeId = activeSimPath
    ? (activeSimPath.nodeIds[simStepIndex] ?? null)
    : null;

  const simVisitedNodeIds = useMemo(() => {
    if (!activeSimPath) return new Set<string>();
    return new Set(activeSimPath.nodeIds.slice(0, simStepIndex + 1));
  }, [activeSimPath, simStepIndex]);

  const simVisitedEdgeIds = useMemo(() => {
    if (!activeSimPath) return new Set<string>();
    return new Set(activeSimPath.edgeIds.slice(0, simStepIndex));
  }, [activeSimPath, simStepIndex]);

  const { nodes, edges } = useMemo(
    () =>
      buildLayoutGraph(
        workflow.nodes,
        workflow.edges,
        effectiveDirection,
        simActiveNodeId,
        simVisitedNodeIds,
        simVisitedEdgeIds,
        pathFilter,
      ),
    [
      workflow.nodes,
      workflow.edges,
      effectiveDirection,
      simActiveNodeId,
      simVisitedNodeIds,
      simVisitedEdgeIds,
      pathFilter,
    ],
  );

  const handleLoadPreset = (presetId: string) => {
    const preset = BANKING_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setFileName(preset.fileName);
    setMarkdown(preset.markdown);
    setDirectionOverride(null);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setActiveSimPath(null);
    setSimStepIndex(0);
    setLayoutVersion((v) => v + 1);
  };

  const handleResetCurrentPreset = () => {
    const preset =
      BANKING_PRESETS.find((p) => p.id === activePresetId) ??
      BANKING_PRESETS[0];
    handleLoadPreset(preset.id);
  };

  const loadFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      if (!content) return;
      setActivePresetId("custom");
      setFileName(file.name);
      setMarkdown(content);
      setDirectionOverride(null);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setActiveSimPath(null);
      setSimStepIndex(0);
      setLayoutVersion((v) => v + 1);
    };
    reader.readAsText(file);
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      loadFile(file);
    }
    e.target.value = "";
  };

  const handleStartSimulation = (pathId: string) => {
    const chosen = simulationPaths.find((p) => p.id === pathId);
    if (!chosen) return;
    setPathFilter("all");
    setActiveSimPath(chosen);
    setSimStepIndex(0);
    setSelectedEdgeId(null);
    setSelectedNodeId(chosen.nodeIds[0] ?? null);
  };

  const handleSimStepChange = (nextIndex: number) => {
    if (!activeSimPath) return;
    const bounded = Math.max(
      0,
      Math.min(nextIndex, activeSimPath.nodeIds.length - 1),
    );
    setSimStepIndex(bounded);
    setSelectedEdgeId(null);
    setSelectedNodeId(activeSimPath.nodeIds[bounded] ?? null);
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(workflow, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName.replace(/\.md$/i, "")}.graph.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 text-slate-900">
      {/* Hidden file input for .md upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.markdown,.txt"
        onChange={handleFileInputChange}
        className="hidden"
      />

      <div className="h-14 shrink-0 bg-white border-b border-slate-200 px-5 flex items-center justify-center">
        <span className="text-base font-bold">{workflow.metadata.jira}: {workflow.metadata.title}</span>
      </div>

      {/* Top Navigation Bar (Strict 3-zone contract) */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-5 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark only */}
        <div className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display">
          LedgerFlow Spec
        </div>

        {/* Zone 2: 4 single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setWorkspaceMode("split")}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              workspaceMode === "split"
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Split Workbench
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode("graph")}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              workspaceMode === "graph"
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Graph Canvas
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode("editor")}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              workspaceMode === "editor"
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Markdown Spec
          </button>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="py-1 border-b-2 border-transparent text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            AI Prompt Guide
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Import .md
          </button>
        </div>
      </header>

      {/* Workspace Controls Toolbar (below header) */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Preset Selector & Reset */}
        <div className="flex items-center gap-2 min-w-0">
          <label
            htmlFor="preset-select"
            className="text-xs font-medium text-slate-500 whitespace-nowrap"
          >
            Blueprint
          </label>
          <select
            id="preset-select"
            value={activePresetId}
            onChange={(e) => handleLoadPreset(e.target.value)}
            className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-600/20 max-w-[260px] truncate"
          >
            {BANKING_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
            {activePresetId === "custom" && (
              <option value="custom">Loaded: {fileName}</option>
            )}
          </select>

          <button
            type="button"
            onClick={handleResetCurrentPreset}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            title="Reload preset markdown"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>


        {/* Graph Filters, Layout & Flow Walkthrough */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented Path Filter */}
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg border border-slate-200/70">
            <button
              type="button"
              onClick={() => setPathFilter("all")}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                pathFilter === "all"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All Paths
            </button>
            <button
              type="button"
              onClick={() => setPathFilter("happy")}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                pathFilter === "happy"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Happy Path
            </button>
            <button
              type="button"
              onClick={() => setPathFilter("error")}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                pathFilter === "error"
                  ? "bg-white text-red-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Error Paths
            </button>
          </div>

          {/* Layout Orientation */}
          <button
            type="button"
            onClick={() => {
              const next = effectiveDirection === "LR" ? "TB" : "LR";
              setDirectionOverride(next);
              setLayoutVersion((v) => v + 1);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            title="Toggle graph flow orientation"
          >
            {effectiveDirection === "LR" ? (
              <>
                <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500" />
                Left to Right
              </>
            ) : (
              <>
                <ArrowDownUp className="w-3.5 h-3.5 text-slate-500" />
                Top to Bottom
              </>
            )}
          </button>

          {/* Flow Walkthrough Launcher */}
          {simulationPaths.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Play className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              <select
                aria-label="Simulate workflow path"
                value={activeSimPath?.id ?? ""}
                onChange={(e) => {
                  if (!e.target.value) {
                    setActiveSimPath(null);
                    setSimStepIndex(0);
                  } else {
                    handleStartSimulation(e.target.value);
                  }
                }}
                className="text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-600/20 max-w-[210px] truncate"
              >
                <option value="">Walkthrough Scenario…</option>
                {simulationPaths.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Main Split / Focused Workbench Viewport */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left: Markdown Editor */}
        {workspaceMode !== "graph" && (
          <div
            className={
              workspaceMode === "editor"
                ? "flex-1 min-w-0 h-full"
                : "w-[380px] xl:w-[430px] shrink-0 h-full hidden lg:block"
            }
          >
            <MarkdownSpecEditor
              fileName={fileName}
              value={markdown}
              onChange={(next) => {
                setMarkdown(next);
              }}
              diagnostics={workflow.diagnostics}
              nodeCount={workflow.nodes.length}
              edgeCount={workflow.edges.length}
              onExportJson={handleExportJson}
            />
          </div>
        )}

        {/* Center: React Flow Node Graph */}
        {workspaceMode !== "editor" && (
          <div className="flex-1 min-w-0 h-full">
            <WorkflowGraphCanvas
              nodes={nodes}
              edges={edges}
              selectedNodeId={selectedNodeId}
              selectedEdgeId={selectedEdgeId}
              onSelectNode={(id) => {
                setSelectedEdgeId(null);
                setSelectedNodeId(id);
              }}
              onSelectEdge={(id) => {
                setSelectedNodeId(null);
                setSelectedEdgeId(id);
              }}
              layoutVersion={layoutVersion}
              direction={effectiveDirection}
              simScenarioName={activeSimPath?.label ?? null}
              simStepIndex={simStepIndex}
              simStepTotal={activeSimPath?.nodeIds.length ?? 0}
              onSimPrev={() => handleSimStepChange(simStepIndex - 1)}
              onSimNext={() => handleSimStepChange(simStepIndex + 1)}
              onSimStop={() => {
                setActiveSimPath(null);
                setSimStepIndex(0);
              }}
              onDropMarkdownFile={loadFile}
            />
          </div>
        )}

        {/* Right: Node & Contract Inspector (Desktop) */}
        <div className="w-[330px] xl:w-[370px] shrink-0 h-full hidden md:block">
          <NodeInspectorPanel
            workflow={workflow}
            selectedNodeId={selectedNodeId}
            selectedEdgeId={selectedEdgeId}
            onSelectNode={(id) => {
              setSelectedEdgeId(null);
              setSelectedNodeId(id);
            }}
            onSelectEdge={(id) => {
              setSelectedNodeId(null);
              setSelectedEdgeId(id);
            }}
          />
        </div>

        {/* Mobile / Small Screen Inspector Drawer */}
        {(selectedNodeId || selectedEdgeId) && (
          <div className="fixed inset-y-0 right-0 z-40 w-full max-w-sm bg-white shadow-xl md:hidden">
            <NodeInspectorPanel
              workflow={workflow}
              selectedNodeId={selectedNodeId}
              selectedEdgeId={selectedEdgeId}
              onSelectNode={(id) => {
                setSelectedEdgeId(null);
                setSelectedNodeId(id);
              }}
              onSelectEdge={(id) => {
                setSelectedNodeId(null);
                setSelectedEdgeId(id);
              }}
            />
          </div>
        )}
      </main>

      {/* AI Prompt & Markdown Spec Modal */}
      <SchemaGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
