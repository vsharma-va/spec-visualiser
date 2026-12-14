import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownUp,
  ArrowLeftRight,
  Moon,
  PanelLeftOpen,
  PanelRightOpen,
  Play,
  RotateCcw,
  Sun,
  Upload,
} from "lucide-react";
import { BANKING_PRESETS } from "./data/bankingPresets";
import { buildLayoutGraph } from "./parser/dagreLayout";
import { parseWorkflowMarkdown } from "./parser/markdownWorkflowParser";
import {
  EdgeKind,
  LayoutDirection,
  ParsedWorkflow,
  WorkflowEdgeSpec,
  WorkflowNodeSpec,
  WorkflowNodeType,
} from "./types/workflow";
import { MarkdownSpecEditor } from "./components/MarkdownSpecEditor";
import { NodeInspectorPanel } from "./components/NodeInspectorPanel";
import { SchemaGuideModal } from "./components/SchemaGuideModal";
import { WorkflowGraphCanvas } from "./components/WorkflowGraphCanvas";
import {
  DraftStatusBar,
  EdgeCreateModal,
  EdgeDetailsUpdate,
  NewNodeInput,
  NodeCreateModal,
  NodeDetailsUpdate,
  NodeModalTab,
  RadialNodeMenu,
  appendEdgeToMarkdown,
  appendNodeToMarkdown,
  computeDiffSummary,
  computeLineDiff,
  computeWorkflowDiff,
  deleteEdgeFromMarkdown,
  deleteNodeFromMarkdown,
  updateEdgeInMarkdown,
  updateNodeDetailsInMarkdown,
  useDraftMarkdown,
} from "./features/manualEdit";

type WorkspaceMode = "split" | "graph" | "editor";
type PathFilter = "all" | "happy" | "error";
type ThemeMode = "light" | "dark";

interface SimulationPath {
  id: string;
  label: string;
  kind: "flow" | "loop" | "error";
  nodeIds: string[];
  edgeIds: string[];
}

const STORAGE_KEY_MD = "ledgerflow_spec_markdown_v1";
const STORAGE_KEY_FILENAME = "ledgerflow_spec_filename_v1";
const STORAGE_KEY_THEME = "ledgerflow_theme_v1";
const STORAGE_KEY_EDITOR_WIDTH = "ledgerflow_editor_width_v1";
const STORAGE_KEY_INSPECTOR_WIDTH = "ledgerflow_inspector_width_v1";
const STORAGE_KEY_EDITOR_OPEN = "ledgerflow_editor_open_v1";
const STORAGE_KEY_INSPECTOR_OPEN = "ledgerflow_inspector_open_v1";

const DEFAULT_EDITOR_WIDTH = 390;
const DEFAULT_INSPECTOR_WIDTH = 350;
const MIN_PANEL_WIDTH = 260;
const MAX_EDITOR_WIDTH = 760;
const MAX_INSPECTOR_WIDTH = 660;
const MIN_CANVAS_WIDTH = 300;

function computeSimulationPaths(workflow: ParsedWorkflow): SimulationPath[] {
  if (workflow.nodes.length === 0) return [];

  const nodeById = new Map(workflow.nodes.map((n) => [n.id, n]));
  const outgoing = new Map<string, typeof workflow.edges>();
  const incomingCount = new Map<string, number>();

  for (const node of workflow.nodes) {
    outgoing.set(node.id, []);
    incomingCount.set(node.id, 0);
  }
  for (const edge of workflow.edges) {
    outgoing.get(edge.source)?.push(edge);
    incomingCount.set(edge.target, (incomingCount.get(edge.target) ?? 0) + 1);
  }

  // Prefer a zero-indegree node; if all nodes participate in cycles, prefer the first UI node.
  const rootNode =
    workflow.nodes.find((n) => (incomingCount.get(n.id) ?? 0) === 0) ??
    workflow.nodes.find((n) => n.type === "ui") ??
    workflow.nodes[0];

  const MAX_PATHS = 36;
  const MAX_NODE_VISITS = 2;

  const flowPaths: SimulationPath[] = [];
  const loopPaths: SimulationPath[] = [];
  const errorPaths: SimulationPath[] = [];
  const seenSignatures = new Set<string>();

  const registerPath = (
    bucket: SimulationPath[],
    kind: SimulationPath["kind"],
    label: string,
    nodeIds: string[],
    edgeIds: string[],
  ) => {
    const signature = edgeIds.join(">");
    if (edgeIds.length === 0 || seenSignatures.has(signature)) return;
    if (
      flowPaths.length + loopPaths.length + errorPaths.length >=
      MAX_PATHS
    ) {
      return;
    }
    seenSignatures.add(signature);
    bucket.push({
      id: `${kind}_${bucket.length}_${signature.slice(0, 24)}`,
      label,
      kind,
      nodeIds: [...nodeIds],
      edgeIds: [...edgeIds],
    });
  };

  const titleOf = (id: string) => nodeById.get(id)?.title ?? id;

  // Edge-based DFS allowing each directed edge once and up to MAX_NODE_VISITS per node
  // so cycles (e.g. menu -> /menu -> menu -> next step) are fully traversable without infinite loops.
  const dfs = (
    currId: string,
    nodeSeq: string[],
    edgeSeq: string[],
    usedEdges: Set<string>,
    nodeVisits: Map<string, number>,
    hasLoop: boolean,
  ) => {
    if (flowPaths.length + loopPaths.length + errorPaths.length >= MAX_PATHS) {
      return;
    }

    const edgesFromCurr = outgoing.get(currId) ?? [];
    const errorEdges = edgesFromCurr.filter(
      (e) => e.kind === "error" && !usedEdges.has(e.id),
    );
    const nextNonErrorEdges = edgesFromCurr.filter(
      (e) =>
        e.kind !== "error" &&
        !usedEdges.has(e.id) &&
        (nodeVisits.get(e.target) ?? 0) < MAX_NODE_VISITS,
    );

    // Record every reachable error branch from the current path
    for (const errEdge of errorEdges) {
      const targetTitle = titleOf(errEdge.target);
      const viaLabel = hasLoop ? " (via loop)" : "";
      registerPath(
        errorPaths,
        "error",
        `Error: ${targetTitle}${viaLabel}`,
        [...nodeSeq, errEdge.target],
        [...edgeSeq, errEdge.id],
      );
    }

    // If no further non-error edge can be followed, record the complete flow
    if (nextNonErrorEdges.length === 0) {
      if (edgeSeq.length > 0) {
        const endTitle = titleOf(currId);
        const startTitle = titleOf(rootNode.id);
        const label = hasLoop
          ? `Flow: ${startTitle} → ${endTitle} (with loop)`
          : `Flow: ${startTitle} → ${endTitle}`;
        registerPath(flowPaths, "flow", label, nodeSeq, edgeSeq);
      }
      return;
    }

    for (const edge of nextNonErrorEdges) {
      const targetVisits = nodeVisits.get(edge.target) ?? 0;
      const closesCycle = targetVisits >= 1;

      const nextNodes = [...nodeSeq, edge.target];
      const nextEdges = [...edgeSeq, edge.id];

      // Also expose the standalone closed loop so developers can step just the cycle
      if (closesCycle) {
        const loopStartIdx = nodeSeq.indexOf(edge.target);
        if (loopStartIdx !== -1) {
          const cycleNodes = nextNodes.slice(loopStartIdx);
          const cycleEdges = nextEdges.slice(loopStartIdx);
          const loopLabel = `Loop: ${cycleNodes.map(titleOf).join(" → ")}`;
          registerPath(loopPaths, "loop", loopLabel, cycleNodes, cycleEdges);
        }
      }

      usedEdges.add(edge.id);
      nodeVisits.set(edge.target, targetVisits + 1);
      dfs(
        edge.target,
        nextNodes,
        nextEdges,
        usedEdges,
        nodeVisits,
        hasLoop || closesCycle,
      );
      nodeVisits.set(edge.target, targetVisits);
      usedEdges.delete(edge.id);
    }
  };

  dfs(
    rootNode.id,
    [rootNode.id],
    [],
    new Set<string>(),
    new Map<string, number>([[rootNode.id, 1]]),
    false,
  );

  // Order: longest loop-inclusive flows first, then direct flows, then standalone loops, then errors
  flowPaths.sort((a, b) => b.nodeIds.length - a.nodeIds.length);
  return [...flowPaths, ...loopPaths, ...errorPaths];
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

  // Manual graph editing state (radial menu, node creator, drag-to-connect edge creator)
  const [radialMenu, setRadialMenu] = useState<{
    open: boolean;
    anchor: { x: number; y: number } | null;
  }>({ open: false, anchor: null });
  const [createNodeType, setCreateNodeType] = useState<WorkflowNodeType | null>(
    null,
  );
  const [editingNodeModal, setEditingNodeModal] = useState<{
    node: WorkflowNodeSpec;
    tab: NodeModalTab;
  } | null>(null);
  const [highlightChanges, setHighlightChanges] = useState(false);
  const [pendingEdge, setPendingEdge] = useState<{
    source: string;
    target: string;
  } | null>(null);

  const draft = useDraftMarkdown({
    originalMarkdown: markdown,
    originalFileName: fileName,
  });

  const [theme, setTheme] = useState<ThemeMode>(() => {
    const stored = localStorage.getItem(STORAGE_KEY_THEME);
    if (stored === "light" || stored === "dark") return stored;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  });

  const isDark = theme === "dark";

  // Resizable & closable side panels
  const mainRef = useRef<HTMLElement>(null);
  const [editorOpen, setEditorOpen] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_KEY_EDITOR_OPEN) !== "false";
  });
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_KEY_INSPECTOR_OPEN) !== "false";
  });
  const [editorWidth, setEditorWidth] = useState<number>(() => {
    const parsed = Number(localStorage.getItem(STORAGE_KEY_EDITOR_WIDTH));
    return Number.isFinite(parsed) && parsed >= MIN_PANEL_WIDTH
      ? Math.min(parsed, MAX_EDITOR_WIDTH)
      : DEFAULT_EDITOR_WIDTH;
  });
  const [inspectorWidth, setInspectorWidth] = useState<number>(() => {
    const parsed = Number(localStorage.getItem(STORAGE_KEY_INSPECTOR_WIDTH));
    return Number.isFinite(parsed) && parsed >= MIN_PANEL_WIDTH
      ? Math.min(parsed, MAX_INSPECTOR_WIDTH)
      : DEFAULT_INSPECTOR_WIDTH;
  });
  const [draggingPane, setDraggingPane] = useState<
    "editor" | "inspector" | null
  >(null);

  // Simulation state
  const [activeSimPath, setActiveSimPath] = useState<SimulationPath | null>(
    null,
  );
  const [simStepIndex, setSimStepIndex] = useState(0);

  // Persist edits, theme, and panel layout to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_MD, markdown);
    localStorage.setItem(STORAGE_KEY_FILENAME, fileName);
  }, [markdown, fileName]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    localStorage.setItem(STORAGE_KEY_THEME, theme);
  }, [isDark, theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_EDITOR_OPEN, String(editorOpen));
    localStorage.setItem(STORAGE_KEY_INSPECTOR_OPEN, String(inspectorOpen));
    localStorage.setItem(STORAGE_KEY_EDITOR_WIDTH, String(editorWidth));
    localStorage.setItem(STORAGE_KEY_INSPECTOR_WIDTH, String(inspectorWidth));
  }, [editorOpen, inspectorOpen, editorWidth, inspectorWidth]);

  // Handle pointer dragging for resizable split panes
  useEffect(() => {
    if (!draggingPane) return;

    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handlePointerMove = (e: PointerEvent) => {
      const container = mainRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();

      if (draggingPane === "editor") {
        const reservedRight = inspectorOpen ? inspectorWidth : 0;
        const maxAllowed = Math.min(
          MAX_EDITOR_WIDTH,
          rect.width - reservedRight - MIN_CANVAS_WIDTH,
        );
        const next = Math.max(
          MIN_PANEL_WIDTH,
          Math.min(e.clientX - rect.left, Math.max(MIN_PANEL_WIDTH, maxAllowed)),
        );
        setEditorWidth(Math.round(next));
      } else {
        const reservedLeft =
          workspaceMode !== "graph" && editorOpen ? editorWidth : 0;
        const maxAllowed = Math.min(
          MAX_INSPECTOR_WIDTH,
          rect.width - reservedLeft - MIN_CANVAS_WIDTH,
        );
        const next = Math.max(
          MIN_PANEL_WIDTH,
          Math.min(
            rect.right - e.clientX,
            Math.max(MIN_PANEL_WIDTH, maxAllowed),
          ),
        );
        setInspectorWidth(Math.round(next));
      }
    };

    const handlePointerUp = () => {
      setDraggingPane(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [draggingPane, editorOpen, inspectorOpen, editorWidth, inspectorWidth, workspaceMode]);

  const originalWorkflow = useMemo(
    () => parseWorkflowMarkdown(markdown),
    [markdown],
  );
  const workflow = useMemo(
    () =>
      draft.hasDraft
        ? parseWorkflowMarkdown(draft.activeMarkdown)
        : originalWorkflow,
    [draft.hasDraft, draft.activeMarkdown, originalWorkflow],
  );
  const displayedEditorMarkdown =
    draft.hasDraft && draft.editorSourceView === "original"
      ? markdown
      : draft.activeMarkdown;
  const displayedWorkflowForEditor =
    draft.hasDraft && draft.editorSourceView === "original"
      ? originalWorkflow
      : workflow;

  const lineDiffSummary = useMemo(() => {
    if (!draft.hasDraft) {
      return { addedLines: 0, removedLines: 0, hasChanges: false };
    }
    return computeDiffSummary(computeLineDiff(markdown, draft.activeMarkdown));
  }, [draft.hasDraft, markdown, draft.activeMarkdown]);

  const workflowDiff = useMemo(() => {
    if (!draft.hasDraft) return null;
    return computeWorkflowDiff(originalWorkflow, workflow);
  }, [draft.hasDraft, originalWorkflow, workflow]);

  const activeHighlightDiff =
    draft.hasDraft && highlightChanges ? workflowDiff : null;
  const effectiveDirection: LayoutDirection =
    directionOverride ?? workflow.metadata.direction;

  const simActiveStepLabel = useMemo(() => {
    if (!activeSimPath) return null;
    const nodeId = activeSimPath.nodeIds[simStepIndex];
    if (!nodeId) return null;
    return workflow.nodes.find((n) => n.id === nodeId)?.title ?? nodeId;
  }, [activeSimPath, simStepIndex, workflow.nodes]);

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
        isDark,
        activeHighlightDiff,
      ),
    [
      workflow.nodes,
      workflow.edges,
      effectiveDirection,
      simActiveNodeId,
      simVisitedNodeIds,
      simVisitedEdgeIds,
      pathFilter,
      isDark,
      activeHighlightDiff,
    ],
  );

  const handleLoadPreset = (presetId: string) => {
    const preset = BANKING_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    draft.discardDraft();
    setHighlightChanges(false);
    setEditingNodeModal(null);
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
      draft.discardDraft();
      setHighlightChanges(false);
      setEditingNodeModal(null);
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
  }, [draft.discardDraft]);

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

  const handleCreateNodeSubmit = (input: NewNodeInput) => {
    let createdNodeId = "";
    draft.applyDraftMutation((current) => {
      const existingIds = parseWorkflowMarkdown(current).nodes.map((n) => n.id);
      const result = appendNodeToMarkdown(current, input, existingIds);
      createdNodeId = result.nodeId;
      return result.markdown;
    });
    setCreateNodeType(null);
    setSelectedEdgeId(null);
    if (createdNodeId) {
      setSelectedNodeId(createdNodeId);
    }
    setLayoutVersion((v) => v + 1);
  };

  const handleCreateEdgeSubmit = (payload: {
    source: string;
    target: string;
    label: string;
    kind: EdgeKind;
  }) => {
    draft.applyDraftMutation((current) => {
      return appendEdgeToMarkdown(current, payload).markdown;
    });
    setPendingEdge(null);
    setLayoutVersion((v) => v + 1);
  };

  const handleUpdateNodeDetails = (
    nodeId: string,
    updates: NodeDetailsUpdate,
  ) => {
    draft.applyDraftMutation((current) =>
      updateNodeDetailsInMarkdown(current, nodeId, updates),
    );
    setEditingNodeModal(null);
  };

  const handleToggleHighlightChanges = () => {
    setHighlightChanges((prev) => {
      const next = !prev;
      if (next && draft.editorSourceView === "original") {
        draft.setEditorSourceView("draft");
      }
      return next;
    });
  };

  const handleUpdateEdgeDetails = (
    edge: WorkflowEdgeSpec,
    updates: EdgeDetailsUpdate,
  ) => {
    draft.applyDraftMutation((current) =>
      updateEdgeInMarkdown(current, edge, updates),
    );
  };

  const handleDeleteNode = (nodeId: string) => {
    draft.applyDraftMutation(
      (current) => deleteNodeFromMarkdown(current, nodeId).markdown,
    );
    setEditingNodeModal(null);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setLayoutVersion((v) => v + 1);
  };

  const handleDeleteEdge = (edge: WorkflowEdgeSpec) => {
    draft.applyDraftMutation((current) =>
      deleteEdgeFromMarkdown(current, edge),
    );
    setSelectedEdgeId(null);
    setLayoutVersion((v) => v + 1);
  };

  const pendingSourceNode = pendingEdge
    ? workflow.nodes.find((n) => n.id === pendingEdge.source) ?? null
    : null;
  const pendingTargetNode = pendingEdge
    ? workflow.nodes.find((n) => n.id === pendingEdge.target) ?? null
    : null;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F6F7F5] dark:bg-[#111315] text-[#141917] dark:text-[#EAECEF]">
      {/* Hidden file input for .md upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.markdown,.txt"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Top Navigation Bar (Strict 3-zone contract) */}
      <header className="h-13 shrink-0 bg-white dark:bg-[#181B1F] border-b border-[#D9DDD6] dark:border-[#2D323B] px-5 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark only */}
        <div className="text-base font-bold tracking-tight text-[#141917] dark:text-[#EAECEF] whitespace-nowrap shrink-0 font-display">
          LedgerFlow Spec
        </div>

        {/* Zone 2: 4 single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setWorkspaceMode("split")}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              workspaceMode === "split"
                ? "border-[#0F52BA] dark:border-[#5CA3FF] text-[#141917] dark:text-[#EAECEF]"
                : "border-transparent text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF]"
            }`}
          >
            Split Workbench
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode("graph")}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              workspaceMode === "graph"
                ? "border-[#0F52BA] dark:border-[#5CA3FF] text-[#141917] dark:text-[#EAECEF]"
                : "border-transparent text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF]"
            }`}
          >
            Graph Canvas
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode("editor")}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              workspaceMode === "editor"
                ? "border-[#0F52BA] dark:border-[#5CA3FF] text-[#141917] dark:text-[#EAECEF]"
                : "border-transparent text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF]"
            }`}
          >
            Markdown Spec
          </button>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="py-1 border-b-2 border-transparent text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors whitespace-nowrap shrink-0"
          >
            Prompt Guide
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white dark:text-[#111315] bg-[#0F52BA] dark:bg-[#4C9AFF] rounded-md hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Import .md
          </button>
        </div>
      </header>

      {/* Feature Context & Controls Bar */}
      <div className="shrink-0 bg-[#FAFBF9] dark:bg-[#14171A] border-b border-[#D9DDD6] dark:border-[#2D323B] px-5 py-2.5 flex flex-wrap items-center justify-between gap-4">
        {/* Left: Primary Feature Heading + Theme Toggle */}
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-[15px] font-semibold text-[#141917] dark:text-[#EAECEF] truncate font-display">
            {workflow.metadata.jira && (
              <span className="text-[#5B645E] dark:text-[#8E96A0] font-medium mr-1.5">
                {workflow.metadata.jira}:
              </span>
            )}
            {workflow.metadata.title}
          </h1>
          <button
            type="button"
            onClick={() =>
              setTheme((prev) => (prev === "dark" ? "light" : "dark"))
            }
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] transition-colors whitespace-nowrap shrink-0"
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5 text-[#E2A23B]" />
                Light
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#5B645E]" />
                Dark
              </>
            )}
          </button>
        </div>

        {/* Right: Quiet Workspace Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            id="preset-select"
            aria-label="Select blueprint"
            value={activePresetId}
            onChange={(e) => handleLoadPreset(e.target.value)}
            className="h-8 text-xs font-medium text-[#141917] dark:text-[#EAECEF] bg-white dark:bg-[#181B1F] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md px-2.5 focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30 max-w-[230px] truncate"
          >
            {BANKING_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
            {activePresetId === "custom" && (
              <option value="custom">{fileName}</option>
            )}
          </select>

          <button
            type="button"
            onClick={handleResetCurrentPreset}
            className="h-8 inline-flex items-center gap-1 px-2.5 text-xs font-medium text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF] border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] rounded-md hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] transition-colors whitespace-nowrap"
            title="Reset to preset markdown"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>

          <div
            className="h-4 w-px bg-[#D9DDD6] dark:bg-[#2D323B] mx-0.5 hidden sm:block"
            aria-hidden="true"
          />

          {/* Segmented Path Filter */}
          <div className="h-8 flex items-center gap-0.5 p-0.5 bg-[#EDEFEA] dark:bg-[#21252B] rounded-md border border-[#D9DDD6] dark:border-[#2D323B]">
            <button
              type="button"
              onClick={() => setPathFilter("all")}
              className={`h-full px-2.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                pathFilter === "all"
                  ? "bg-white dark:bg-[#181B1F] text-[#141917] dark:text-[#EAECEF]"
                  : "text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF]"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setPathFilter("happy")}
              className={`h-full px-2.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                pathFilter === "happy"
                  ? "bg-white dark:bg-[#181B1F] text-[#141917] dark:text-[#EAECEF]"
                  : "text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF]"
              }`}
            >
              Happy
            </button>
            <button
              type="button"
              onClick={() => setPathFilter("error")}
              className={`h-full px-2.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                pathFilter === "error"
                  ? "bg-white dark:bg-[#181B1F] text-[#C2272D] dark:text-[#F06469]"
                  : "text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF]"
              }`}
            >
              Errors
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
            className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium text-[#141917] dark:text-[#EAECEF] bg-white dark:bg-[#181B1F] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] transition-colors whitespace-nowrap"
            title="Toggle graph flow orientation"
          >
            {effectiveDirection === "LR" ? (
              <>
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#5B645E] dark:text-[#8E96A0]" />
                Left to Right
              </>
            ) : (
              <>
                <ArrowDownUp className="w-3.5 h-3.5 text-[#5B645E] dark:text-[#8E96A0]" />
                Top to Bottom
              </>
            )}
          </button>

          {/* Flow Walkthrough Launcher */}
          {simulationPaths.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Play className="w-3.5 h-3.5 text-[#0F52BA] dark:text-[#5CA3FF] shrink-0" />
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
                className="h-8 text-xs font-medium text-[#141917] dark:text-[#EAECEF] bg-white dark:bg-[#181B1F] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md px-2.5 focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30 max-w-[230px] truncate"
              >
                <option value="">Walkthrough…</option>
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

      {/* Draft Copy Status Bar (only visible after manual edits fork the original) */}
      {draft.hasDraft && (
        <DraftStatusBar
          draftFileName={draft.draftFileName}
          editorSourceView={draft.editorSourceView}
          highlightChanges={highlightChanges}
          addedLines={lineDiffSummary.addedLines}
          removedLines={lineDiffSummary.removedLines}
          onToggleHighlightChanges={handleToggleHighlightChanges}
          onChangeView={draft.setEditorSourceView}
          onSaveToPc={draft.saveDraftToPc}
          onDiscardDraft={() => {
            draft.discardDraft();
            setHighlightChanges(false);
            setEditingNodeModal(null);
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
            setLayoutVersion((v) => v + 1);
          }}
        />
      )}

      {/* Main Split / Focused Workbench Viewport */}
      <main ref={mainRef} className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* Floating reopen button for closed Markdown viewer */}
        {workspaceMode === "split" && !editorOpen && (
          <button
            type="button"
            onClick={() => setEditorOpen(true)}
            aria-label="Open markdown panel"
            title="Open markdown panel"
            className="hidden lg:inline-flex absolute top-3 left-3 z-20 items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-[#141917] dark:text-[#EAECEF] bg-white/95 dark:bg-[#181B1F]/95 backdrop-blur-sm border border-[#D9DDD6] dark:border-[#2D323B] rounded-md shadow-sm hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] transition-colors whitespace-nowrap"
          >
            <PanelLeftOpen className="w-3.5 h-3.5 text-[#5B645E] dark:text-[#8E96A0]" />
            Spec
          </button>
        )}

        {/* Floating reopen button for closed Node Inspector panel */}
        {!inspectorOpen && (
          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            aria-label="Open node inspector panel"
            title="Open node inspector panel"
            className={`hidden md:inline-flex absolute z-20 items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-[#141917] dark:text-[#EAECEF] bg-white/95 dark:bg-[#181B1F]/95 backdrop-blur-sm border border-[#D9DDD6] dark:border-[#2D323B] rounded-md shadow-sm hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] transition-colors whitespace-nowrap ${
              workspaceMode === "editor" ? "top-16 right-4" : "top-3 right-3"
            }`}
          >
            <PanelRightOpen className="w-3.5 h-3.5 text-[#5B645E] dark:text-[#8E96A0]" />
            Inspector
          </button>
        )}

        {/* Left: Markdown Editor */}
        {workspaceMode !== "graph" &&
          (workspaceMode === "editor" || editorOpen) && (
            <div
              className={
                workspaceMode === "editor"
                  ? "flex-1 min-w-0 h-full"
                  : "shrink-0 h-full hidden lg:block"
              }
              style={
                workspaceMode === "split"
                  ? { width: `${editorWidth}px` }
                  : undefined
              }
            >
              <MarkdownSpecEditor
                fileName={
                  draft.hasDraft && draft.editorSourceView === "draft"
                    ? draft.draftFileName
                    : fileName
                }
                value={displayedEditorMarkdown}
                onChange={(next) => {
                  if (draft.hasDraft) {
                    draft.setWorkingDraft(next);
                  } else {
                    setMarkdown(next);
                  }
                }}
                readOnly={draft.hasDraft && draft.editorSourceView === "original"}
                statusLabel={
                  draft.hasDraft
                    ? draft.editorSourceView === "original"
                      ? "Original (unchanged)"
                      : "Draft copy"
                    : undefined
                }
                originalMarkdown={draft.hasDraft ? markdown : undefined}
                highlightChanges={draft.hasDraft && highlightChanges}
                onToggleHighlightChanges={handleToggleHighlightChanges}
                diagnostics={displayedWorkflowForEditor.diagnostics}
                nodeCount={displayedWorkflowForEditor.nodes.length}
                edgeCount={displayedWorkflowForEditor.edges.length}
                onExportJson={handleExportJson}
                onClose={
                  workspaceMode === "split"
                    ? () => setEditorOpen(false)
                    : undefined
                }
              />
            </div>
          )}

        {/* Left Resize Handle */}
        {workspaceMode === "split" && editorOpen && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize markdown panel"
            aria-valuenow={editorWidth}
            aria-valuemin={MIN_PANEL_WIDTH}
            aria-valuemax={MAX_EDITOR_WIDTH}
            tabIndex={0}
            title="Drag to resize · Double-click to reset"
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingPane("editor");
            }}
            onDoubleClick={() => setEditorWidth(DEFAULT_EDITOR_WIDTH)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                setEditorWidth((w) => Math.max(MIN_PANEL_WIDTH, w - 24));
              } else if (e.key === "ArrowRight") {
                setEditorWidth((w) => Math.min(MAX_EDITOR_WIDTH, w + 24));
              }
            }}
            className={`hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center border-r border-[#D9DDD6] dark:border-[#2D323B] transition-colors focus-visible:outline-none focus-visible:bg-[#0F52BA]/40 ${
              draggingPane === "editor"
                ? "bg-[#0F52BA]/25 dark:bg-[#5CA3FF]/25 border-r-[#0F52BA] dark:border-r-[#5CA3FF]"
                : "bg-transparent hover:bg-[#0F52BA]/15 dark:hover:bg-[#5CA3FF]/15"
            }`}
          />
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
                if (id && !inspectorOpen) setInspectorOpen(true);
              }}
              onSelectEdge={(id) => {
                setSelectedNodeId(null);
                setSelectedEdgeId(id);
                if (id && !inspectorOpen) setInspectorOpen(true);
              }}
              layoutVersion={layoutVersion}
              direction={effectiveDirection}
              simScenarioName={activeSimPath?.label ?? null}
              simStepIndex={simStepIndex}
              simStepTotal={activeSimPath?.nodeIds.length ?? 0}
              simStepLabel={simActiveStepLabel}
              onSimPrev={() => handleSimStepChange(simStepIndex - 1)}
              onSimNext={() => handleSimStepChange(simStepIndex + 1)}
              onSimStop={() => {
                setActiveSimPath(null);
                setSimStepIndex(0);
              }}
              onDropMarkdownFile={loadFile}
              onOpenRadialMenu={(anchor) =>
                setRadialMenu({ open: true, anchor })
              }
              onConnectNodes={(connection) => setPendingEdge(connection)}
              hasHighlightChanges={Boolean(activeHighlightDiff?.hasChanges)}
              isDark={isDark}
            />
          </div>
        )}

        {/* Right Resize Handle */}
        {inspectorOpen && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize node inspector panel"
            aria-valuenow={inspectorWidth}
            aria-valuemin={MIN_PANEL_WIDTH}
            aria-valuemax={MAX_INSPECTOR_WIDTH}
            tabIndex={0}
            title="Drag to resize · Double-click to reset"
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingPane("inspector");
            }}
            onDoubleClick={() => setInspectorWidth(DEFAULT_INSPECTOR_WIDTH)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                setInspectorWidth((w) => Math.min(MAX_INSPECTOR_WIDTH, w + 24));
              } else if (e.key === "ArrowRight") {
                setInspectorWidth((w) => Math.max(MIN_PANEL_WIDTH, w - 24));
              }
            }}
            className={`hidden md:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center border-l border-[#D9DDD6] dark:border-[#2D323B] transition-colors focus-visible:outline-none focus-visible:bg-[#0F52BA]/40 ${
              draggingPane === "inspector"
                ? "bg-[#0F52BA]/25 dark:bg-[#5CA3FF]/25 border-l-[#0F52BA] dark:border-l-[#5CA3FF]"
                : "bg-transparent hover:bg-[#0F52BA]/15 dark:hover:bg-[#5CA3FF]/15"
            }`}
          />
        )}

        {/* Right: Node & Contract Inspector (Desktop) */}
        {inspectorOpen && (
          <div
            className="shrink-0 h-full hidden md:block"
            style={{ width: `${inspectorWidth}px` }}
          >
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
              onUpdateNodeDetails={handleUpdateNodeDetails}
              onOpenFullNodeEditor={(node, tab = "basics") =>
                setEditingNodeModal({ node, tab })
              }
              onUpdateEdgeDetails={handleUpdateEdgeDetails}
              onDeleteNode={handleDeleteNode}
              onDeleteEdge={handleDeleteEdge}
              workflowDiff={activeHighlightDiff}
              highlightChanges={draft.hasDraft && highlightChanges}
              onClose={() => setInspectorOpen(false)}
            />
          </div>
        )}

        {/* Mobile / Small Screen Inspector Drawer */}
        {(selectedNodeId || selectedEdgeId) && (
          <div className="fixed inset-y-0 right-0 z-40 w-full max-w-sm bg-white dark:bg-[#181B1F] border-l border-[#D9DDD6] dark:border-[#2D323B] shadow-xl md:hidden">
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
              onUpdateNodeDetails={handleUpdateNodeDetails}
              onOpenFullNodeEditor={(node, tab = "basics") =>
                setEditingNodeModal({ node, tab })
              }
              onUpdateEdgeDetails={handleUpdateEdgeDetails}
              onDeleteNode={handleDeleteNode}
              onDeleteEdge={handleDeleteEdge}
              workflowDiff={activeHighlightDiff}
              highlightChanges={draft.hasDraft && highlightChanges}
              onClose={() => {
                setSelectedNodeId(null);
                setSelectedEdgeId(null);
              }}
            />
          </div>
        )}
      </main>

      {/* AI Prompt & Markdown Spec Modal */}
      <SchemaGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />

      {/* Middle-click Radial Node Menu */}
      <RadialNodeMenu
        open={radialMenu.open}
        anchor={radialMenu.anchor}
        onSelectType={(type) => {
          setRadialMenu({ open: false, anchor: null });
          setCreateNodeType(type);
        }}
        onClose={() => setRadialMenu({ open: false, anchor: null })}
      />

      {/* New / Edit Node Details Modal */}
      <NodeCreateModal
        open={createNodeType !== null || editingNodeModal !== null}
        initialType={editingNodeModal?.node.type ?? createNodeType ?? "ui"}
        initialTab={editingNodeModal?.tab ?? "basics"}
        editingNode={editingNodeModal?.node ?? null}
        existingNodeIds={workflow.nodes.map((n) => n.id)}
        onSubmit={handleCreateNodeSubmit}
        onSubmitEdit={handleUpdateNodeDetails}
        onCancel={() => {
          setCreateNodeType(null);
          setEditingNodeModal(null);
        }}
      />

      {/* Drag-and-Drop Edge Creation Modal */}
      <EdgeCreateModal
        open={pendingEdge !== null}
        sourceNode={pendingSourceNode}
        targetNode={pendingTargetNode}
        onSubmit={handleCreateEdgeSubmit}
        onCancel={() => setPendingEdge(null)}
      />
    </div>
  );
}
