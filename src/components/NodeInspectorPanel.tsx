import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  Check,
  Copy,
  PanelRightClose,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import {
  oneDark,
  oneLight,
} from 'react-syntax-highlighter/dist/esm/styles/prism';
import {
  EdgeKind,
  ParsedWorkflow,
  WorkflowEdgeSpec,
  WorkflowNodeSpec,
} from '../types/workflow';
import {
  buildEdgeDiffKey,
  EDGE_KIND_OPTIONS,
  EdgeDetailsUpdate,
  HTTP_METHODS,
  NodeDetailsUpdate,
  NodeModalTab,
  WorkflowDiff,
} from '../features/manualEdit';

interface NodeInspectorPanelProps {
  workflow: ParsedWorkflow;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  onUpdateNodeDetails?: (nodeId: string, updates: NodeDetailsUpdate) => void;
  onOpenFullNodeEditor?: (node: WorkflowNodeSpec, tab?: NodeModalTab) => void;
  onUpdateEdgeDetails?: (edge: WorkflowEdgeSpec, updates: EdgeDetailsUpdate) => void;
  onDeleteNode?: (nodeId: string) => void;
  onDeleteEdge?: (edge: WorkflowEdgeSpec) => void;
  workflowDiff?: WorkflowDiff | null;
  highlightChanges?: boolean;
  onClose?: () => void;
}

function CopyCodeBlock({
  title,
  code,
  codeLanguage,
}: {
  title: string;
  code: string;
  codeLanguage?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  const lines = code.split('\n');

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[#141917] dark:text-[#EAECEF]">
          {title}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-[#157347] dark:text-[#48B884]" />
              Copied
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <div className="rounded-md border border-[#D9DDD6] dark:border-[#2D323B] overflow-hidden">
        <SyntaxHighlighter
          language={codeLanguage || 'text'}
          style={isDark ? oneDark : oneLight}
          showLineNumbers={true}
          wrapLines={true}
          customStyle={{
            margin: 0,
            padding: '0.75rem',
            fontSize: '11px',
            lineHeight: '1.6',
            fontFamily: 'JetBrains Mono, monospace',
            background: isDark ? '#111315' : '#F6F7F5',
          }}
          lineProps={(lineNumber) => {
            const currentLine = lines[lineNumber - 1] ?? '';
            if (currentLine.startsWith('+')) {
              return {
                style: {
                  display: 'block',
                  backgroundColor: isDark
                    ? 'rgba(72, 184, 132, 0.18)'
                    : 'rgba(21, 115, 71, 0.12)',
                },
              };
            }
            if (currentLine.startsWith('-')) {
              return {
                style: {
                  display: 'block',
                  backgroundColor: isDark
                    ? 'rgba(240, 100, 105, 0.18)'
                    : 'rgba(194, 39, 45, 0.12)',
                },
              };
            }
            return { style: { display: 'block' } };
          }}
        >
          {code}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}

const NODE_TYPE_LABELS: Record<string, string> = {
  ui: 'Interface',
  endpoint: 'API Endpoint',
  parser: 'Parser',
  service: 'Core Service',
  display: 'Display State',
  error: 'Error State',
};

export function NodeInspectorPanel({
  workflow,
  selectedNodeId,
  selectedEdgeId,
  onSelectNode,
  onSelectEdge,
  onUpdateNodeDetails,
  onOpenFullNodeEditor,
  onUpdateEdgeDetails,
  onDeleteNode,
  onDeleteEdge,
  workflowDiff = null,
  highlightChanges = false,
  onClose,
}: NodeInspectorPanelProps) {
  const [editingNode, setEditingNode] = useState(false);
  const [confirmDeleteNode, setConfirmDeleteNode] = useState(false);
  const [nodeTitleDraft, setNodeTitleDraft] = useState('');
  const [nodeSummaryDraft, setNodeSummaryDraft] = useState('');
  const [nodeFilePathDraft, setNodeFilePathDraft] = useState('');
  const [nodeTriggerDraft, setNodeTriggerDraft] = useState('');
  const [nodeMethodDraft, setNodeMethodDraft] = useState('POST');
  const [nodeEndpointDraft, setNodeEndpointDraft] = useState('');
  const [nodeAuthDraft, setNodeAuthDraft] = useState('');
  const [nodeRecoveryDraft, setNodeRecoveryDraft] = useState('');

  const [editingEdge, setEditingEdge] = useState(false);
  const [confirmDeleteEdge, setConfirmDeleteEdge] = useState(false);
  const [edgeLabelDraft, setEdgeLabelDraft] = useState('');
  const [edgeKindDraft, setEdgeKindDraft] = useState<EdgeKind>('happy');

  const selectedNode: WorkflowNodeSpec | undefined = workflow.nodes.find(
    (n) => n.id === selectedNodeId
  );
  const selectedEdge: WorkflowEdgeSpec | undefined = workflow.edges.find(
    (e) => e.id === selectedEdgeId
  );

  // Reset inline edit & delete confirmation state whenever selection changes
  useEffect(() => {
    setEditingNode(false);
    setConfirmDeleteNode(false);
  }, [selectedNodeId]);

  useEffect(() => {
    setEditingEdge(false);
    setConfirmDeleteEdge(false);
  }, [selectedEdgeId]);

  const startEditingNode = (tab: NodeModalTab = 'basics') => {
    if (!selectedNode) return;
    setConfirmDeleteNode(false);
    if (onOpenFullNodeEditor) {
      onOpenFullNodeEditor(selectedNode, tab);
      return;
    }
    setNodeTitleDraft(selectedNode.title);
    setNodeSummaryDraft(selectedNode.summary);
    setNodeFilePathDraft(selectedNode.filePath || '');
    setNodeTriggerDraft(selectedNode.trigger || '');
    setNodeMethodDraft(selectedNode.method || 'POST');
    setNodeEndpointDraft(selectedNode.endpoint || '');
    setNodeAuthDraft(selectedNode.auth || '');
    setNodeRecoveryDraft(selectedNode.recovery || '');
    setEditingNode(true);
  };

  const handleSaveNodeDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNode || !onUpdateNodeDetails) return;
    onUpdateNodeDetails(selectedNode.id, {
      title: nodeTitleDraft.trim() || selectedNode.title,
      summary: nodeSummaryDraft.trim(),
      filePath: nodeFilePathDraft.trim(),
      trigger: nodeTriggerDraft.trim(),
      method:
        selectedNode.type === 'endpoint' || nodeEndpointDraft.trim()
          ? nodeMethodDraft
          : undefined,
      endpoint: nodeEndpointDraft.trim(),
      auth: nodeAuthDraft.trim(),
      recovery: nodeRecoveryDraft.trim(),
    });
    setEditingNode(false);
  };

  const startEditingEdge = () => {
    if (!selectedEdge) return;
    setConfirmDeleteEdge(false);
    setEdgeLabelDraft(selectedEdge.label);
    setEdgeKindDraft(selectedEdge.kind);
    setEditingEdge(true);
  };

  const handleSaveEdgeDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEdge || !onUpdateEdgeDetails) return;
    onUpdateEdgeDetails(selectedEdge, {
      label: edgeLabelDraft.trim() || selectedEdge.label,
      kind: edgeKindDraft,
    });
    setEditingEdge(false);
  };

  // Edge Inspector View
  if (selectedEdge) {
    const sourceNode = workflow.nodes.find((n) => n.id === selectedEdge.source);
    const targetNode = workflow.nodes.find((n) => n.id === selectedEdge.target);
    const edgeDiffKey = buildEdgeDiffKey(selectedEdge.source, selectedEdge.target);
    const edgeChangeStatus =
      highlightChanges && workflowDiff
        ? workflowDiff.addedEdgeKeys.has(edgeDiffKey)
          ? 'added'
          : workflowDiff.modifiedEdgeKeys.has(edgeDiffKey)
            ? 'modified'
            : null
        : null;

    return (
      <aside className="h-full flex flex-col bg-white dark:bg-[#181B1F] overflow-y-auto">
        <div className="px-5 py-4 border-b border-[#D9DDD6] dark:border-[#2D323B] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="text-xs text-[#5B645E] dark:text-[#8E96A0] tabular-nums">
                Flow transition at line {selectedEdge.lineNumber}
              </div>
              {edgeChangeStatus && (
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded whitespace-nowrap ${
                    edgeChangeStatus === 'added'
                      ? 'bg-[#157347] dark:bg-[#2F9E68] text-white'
                      : 'bg-[#A86400] dark:bg-[#C68A1E] text-white'
                  }`}
                >
                  {edgeChangeStatus === 'added' ? 'Added' : 'Edited'}
                </span>
              )}
            </div>
            <h2 className="text-base font-semibold text-[#141917] dark:text-[#EAECEF] mt-1 leading-snug">
              {selectedEdge.label}
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {onUpdateEdgeDetails && !editingEdge && (
              <button
                type="button"
                onClick={startEditingEdge}
                className="p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
                aria-label="Edit edge details"
                title="Edit edge label and flow type"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
            {onDeleteEdge && (
              <button
                type="button"
                onClick={() => {
                  setEditingEdge(false);
                  setConfirmDeleteEdge(true);
                }}
                className="p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#FDF2F2] dark:hover:bg-[#2A1517] hover:text-[#C2272D] dark:hover:text-[#F06469] transition-colors"
                aria-label="Delete edge"
                title="Delete edge from draft"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectEdge(null)}
              className="p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
              aria-label="Back to overview"
              title="Back to overview"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
                aria-label="Close inspector panel"
                title="Close inspector panel"
              >
                <PanelRightClose className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="p-5 space-y-6">
          {confirmDeleteEdge && onDeleteEdge && (
            <div className="p-3.5 rounded-md border border-[#F2C6C8] dark:border-[#5C2629] bg-[#FDF2F2] dark:bg-[#2A1517] space-y-2.5">
              <p className="text-xs text-[#931B20] dark:text-[#F8A5A8] leading-snug">
                Remove this connection from your draft copy? Your original markdown stays unchanged.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteEdge(false)}
                  className="h-7 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEdge(selectedEdge);
                    setConfirmDeleteEdge(false);
                  }}
                  className="h-7 px-2.5 rounded-md bg-[#C2272D] dark:bg-[#E04F55] text-white text-[11px] font-medium hover:opacity-90"
                >
                  Delete edge
                </button>
              </div>
            </div>
          )}

          {editingEdge ? (
            <form onSubmit={handleSaveEdgeDetails} className="space-y-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="inspector-edge-label"
                  className="block text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                >
                  Edge label
                </label>
                <input
                  id="inspector-edge-label"
                  type="text"
                  value={edgeLabelDraft}
                  onChange={(e) => setEdgeLabelDraft(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] text-xs text-[#141917] dark:text-[#EAECEF] focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="inspector-edge-kind"
                  className="block text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                >
                  Transition type
                </label>
                <select
                  id="inspector-edge-kind"
                  value={edgeKindDraft}
                  onChange={(e) => setEdgeKindDraft(e.target.value as EdgeKind)}
                  className="w-full h-8 px-2 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] text-xs text-[#141917] dark:text-[#EAECEF] focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                >
                  {EDGE_KIND_OPTIONS.map((opt) => (
                    <option key={opt.kind} value={opt.kind}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingEdge(false)}
                  className="h-7 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-7 px-2.5 rounded-md bg-[#0F52BA] dark:bg-[#4C9AFF] text-white dark:text-[#111315] text-[11px] font-medium hover:opacity-90"
                >
                  Save to draft
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-1">
              <div className="text-xs text-[#5B645E] dark:text-[#8E96A0]">
                Transition type
              </div>
              <div className="text-sm font-semibold text-[#141917] dark:text-[#EAECEF]">
                {selectedEdge.kind === 'error'
                  ? 'Error / Failure Path'
                  : selectedEdge.kind === 'success'
                    ? '2xx Success Response'
                    : selectedEdge.kind === 'async'
                      ? 'Async / Retry Path'
                      : 'Primary Data Flow'}
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-4 border-t border-[#EDEFEA] dark:border-[#21252B]">
            <div className="text-xs text-[#5B645E] dark:text-[#8E96A0]">
              Connected steps
            </div>
            {sourceNode && (
              <button
                type="button"
                onClick={() => {
                  onSelectEdge(null);
                  onSelectNode(sourceNode.id);
                }}
                className="w-full text-left p-3 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] hover:bg-[#F6F7F5] dark:hover:bg-[#21252B] transition-colors"
              >
                <div className="text-[11px] text-[#5B645E] dark:text-[#8E96A0]">From</div>
                <div className="text-xs font-semibold text-[#141917] dark:text-[#EAECEF] mt-0.5">
                  {sourceNode.title}
                </div>
              </button>
            )}
            <div className="flex justify-center text-[#8E96A0]">
              <ArrowDown className="w-3.5 h-3.5" />
            </div>
            {targetNode && (
              <button
                type="button"
                onClick={() => {
                  onSelectEdge(null);
                  onSelectNode(targetNode.id);
                }}
                className="w-full text-left p-3 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] hover:bg-[#F6F7F5] dark:hover:bg-[#21252B] transition-colors"
              >
                <div className="text-[11px] text-[#5B645E] dark:text-[#8E96A0]">To</div>
                <div className="text-xs font-semibold text-[#141917] dark:text-[#EAECEF] mt-0.5">
                  {targetNode.title}
                </div>
              </button>
            )}
          </div>
        </div>
      </aside>
    );
  }

  // Node Inspector View
  if (selectedNode) {
    const incoming = workflow.edges.filter((e) => e.target === selectedNode.id);
    const outgoing = workflow.edges.filter((e) => e.source === selectedNode.id);
    const nodeChangeStatus =
      highlightChanges && workflowDiff
        ? workflowDiff.addedNodeIds.has(selectedNode.id)
          ? 'added'
          : workflowDiff.modifiedNodeIds.has(selectedNode.id)
            ? 'modified'
            : null
        : null;
    const changedFields =
      highlightChanges && workflowDiff
        ? workflowDiff.changedNodeFields.get(selectedNode.id) ?? null
        : null;
    const isFieldChanged = (field: string) =>
      nodeChangeStatus === 'added' || Boolean(changedFields?.has(field));
    const fieldHighlightClass = (field: string) =>
      isFieldChanged(field)
        ? nodeChangeStatus === 'added'
          ? 'border-l-2 border-[#157347] dark:border-[#48B884] pl-2.5 bg-[#EFF8F3]/60 dark:bg-[#12261E]/40 py-1 pr-2 rounded-r'
          : 'border-l-2 border-[#A86400] dark:border-[#E2A23B] pl-2.5 bg-[#FCF6EB]/70 dark:bg-[#281F12]/40 py-1 pr-2 rounded-r'
        : '';
    const hasMissingMetadata =
      !selectedNode.summary ||
      !selectedNode.filePath ||
      !selectedNode.trigger ||
      !selectedNode.endpoint ||
      !selectedNode.auth ||
      !selectedNode.recovery;
    const hasMissingContracts =
      !selectedNode.payload || !selectedNode.response || !selectedNode.snippet;
    const hasMissingRules =
      selectedNode.parsingRules.length === 0 ||
      selectedNode.displayRules.length === 0 ||
      selectedNode.errorCases.length === 0;
    const canEditNode = Boolean(onOpenFullNodeEditor || onUpdateNodeDetails);

    return (
      <aside className="h-full flex flex-col bg-white dark:bg-[#181B1F] overflow-y-auto">
        <div className="px-5 py-4 border-b border-[#D9DDD6] dark:border-[#2D323B] flex items-start justify-between gap-3 bg-white dark:bg-[#181B1F] sticky top-0 z-10">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="text-xs font-medium text-[#5B645E] dark:text-[#8E96A0] tabular-nums">
                {NODE_TYPE_LABELS[selectedNode.type] ?? selectedNode.type} at line {selectedNode.lineNumber}
              </div>
              {nodeChangeStatus && (
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded whitespace-nowrap ${
                    nodeChangeStatus === 'added'
                      ? 'bg-[#157347] dark:bg-[#2F9E68] text-white'
                      : 'bg-[#A86400] dark:bg-[#C68A1E] text-white'
                  }`}
                >
                  {nodeChangeStatus === 'added' ? 'Added' : 'Edited'}
                </span>
              )}
            </div>
            <h2
              className={`text-base font-semibold text-[#141917] dark:text-[#EAECEF] leading-snug ${fieldHighlightClass('title')}`}
            >
              {selectedNode.title}
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {canEditNode && !editingNode && (
              <button
                type="button"
                onClick={() => startEditingNode('basics')}
                className="p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
                aria-label="Edit node details"
                title="Edit all node metadata and sections"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
            {onDeleteNode && (
              <button
                type="button"
                onClick={() => {
                  setEditingNode(false);
                  setConfirmDeleteNode(true);
                }}
                className="p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#FDF2F2] dark:hover:bg-[#2A1517] hover:text-[#C2272D] dark:hover:text-[#F06469] transition-colors"
                aria-label="Delete node"
                title="Delete node from draft"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectNode(null)}
              className="p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
              aria-label="Back to overview"
              title="Back to overview"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
                aria-label="Close inspector panel"
                title="Close inspector panel"
              >
                <PanelRightClose className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="p-5 space-y-6">
          {confirmDeleteNode && onDeleteNode && (
            <div className="p-3.5 rounded-md border border-[#F2C6C8] dark:border-[#5C2629] bg-[#FDF2F2] dark:bg-[#2A1517] space-y-2.5">
              <p className="text-xs text-[#931B20] dark:text-[#F8A5A8] leading-snug">
                Delete <span className="font-semibold">{selectedNode.title}</span>
                {incoming.length + outgoing.length > 0
                  ? ` and ${incoming.length + outgoing.length} connected ${
                      incoming.length + outgoing.length === 1 ? 'flow' : 'flows'
                    }`
                  : ''}{' '}
                from your draft copy? Your original markdown stays unchanged.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteNode(false)}
                  className="h-7 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteNode(selectedNode.id);
                    setConfirmDeleteNode(false);
                  }}
                  className="h-7 px-2.5 rounded-md bg-[#C2272D] dark:bg-[#E04F55] text-white text-[11px] font-medium hover:opacity-90"
                >
                  Delete node
                </button>
              </div>
            </div>
          )}

          {editingNode ? (
            <form
              onSubmit={handleSaveNodeDetails}
              className="space-y-3 p-3.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#14171A]"
            >
              <div className="space-y-1">
                <label
                  htmlFor="inspector-node-title"
                  className="block text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                >
                  Title
                </label>
                <input
                  id="inspector-node-title"
                  type="text"
                  value={nodeTitleDraft}
                  onChange={(e) => setNodeTitleDraft(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] text-xs text-[#141917] dark:text-[#EAECEF] focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="inspector-node-description"
                  className="block text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                >
                  Description
                </label>
                <textarea
                  id="inspector-node-description"
                  rows={3}
                  value={nodeSummaryDraft}
                  onChange={(e) => setNodeSummaryDraft(e.target.value)}
                  placeholder="Describe this node's purpose and rules..."
                  className="w-full px-2.5 py-2 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] text-xs text-[#141917] dark:text-[#EAECEF] placeholder:text-[#8E96A0] resize-y leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="inspector-node-filepath"
                  className="block text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                >
                  Source module
                </label>
                <input
                  id="inspector-node-filepath"
                  type="text"
                  value={nodeFilePathDraft}
                  onChange={(e) => setNodeFilePathDraft(e.target.value)}
                  placeholder="components/Example"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] font-mono text-[11px] text-[#141917] dark:text-[#EAECEF] focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="inspector-node-trigger"
                  className="block text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                >
                  Trigger
                </label>
                <input
                  id="inspector-node-trigger"
                  type="text"
                  value={nodeTriggerDraft}
                  onChange={(e) => setNodeTriggerDraft(e.target.value)}
                  placeholder="User action or upstream event"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] text-[11px] text-[#141917] dark:text-[#EAECEF] focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                />
              </div>
              <div className="grid grid-cols-[84px_1fr] gap-2">
                <div className="space-y-1">
                  <label
                    htmlFor="inspector-node-method"
                    className="block text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                  >
                    Method
                  </label>
                  <select
                    id="inspector-node-method"
                    value={nodeMethodDraft}
                    onChange={(e) => setNodeMethodDraft(e.target.value)}
                    className="w-full h-8 px-1.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] font-mono text-[11px] text-[#141917] dark:text-[#EAECEF] focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                  >
                    {HTTP_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="inspector-node-endpoint"
                    className="block text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                  >
                    Endpoint
                  </label>
                  <input
                    id="inspector-node-endpoint"
                    type="text"
                    value={nodeEndpointDraft}
                    onChange={(e) => setNodeEndpointDraft(e.target.value)}
                    placeholder="/api/v2/resource"
                    className="w-full h-8 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] font-mono text-[11px] text-[#141917] dark:text-[#EAECEF] focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="inspector-node-auth"
                  className="block text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                >
                  Auth / headers
                </label>
                <input
                  id="inspector-node-auth"
                  type="text"
                  value={nodeAuthDraft}
                  onChange={(e) => setNodeAuthDraft(e.target.value)}
                  placeholder="Bearer JWT + Idempotency-Key"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] font-mono text-[11px] text-[#141917] dark:text-[#EAECEF] focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="inspector-node-recovery"
                  className="block text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]"
                >
                  Recovery / action
                </label>
                <input
                  id="inspector-node-recovery"
                  type="text"
                  value={nodeRecoveryDraft}
                  onChange={(e) => setNodeRecoveryDraft(e.target.value)}
                  placeholder="Fallback or retry instruction"
                  className="w-full h-8 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] text-[11px] text-[#141917] dark:text-[#EAECEF] focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingNode(false)}
                  className="h-7 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-7 px-2.5 rounded-md bg-[#0F52BA] dark:bg-[#4C9AFF] text-white dark:text-[#111315] text-[11px] font-medium hover:opacity-90"
                >
                  Save to draft
                </button>
              </div>
            </form>
          ) : selectedNode.summary ? (
            <p
              className={`text-[13px] text-[#5B645E] dark:text-[#8E96A0] leading-relaxed ${fieldHighlightClass('summary')}`}
            >
              {selectedNode.summary}
            </p>
          ) : canEditNode ? (
            <button
              type="button"
              onClick={() => startEditingNode('basics')}
              className="text-xs font-medium text-[#0F52BA] dark:text-[#5CA3FF] hover:underline"
            >
              + Add description for this node
            </button>
          ) : null}

          {/* Endpoint / Trigger / Auth / Recovery Details */}
          {(selectedNode.endpoint || selectedNode.trigger || selectedNode.auth || selectedNode.filePath || selectedNode.recovery) && (
            <div className="space-y-3 pt-4 border-t border-[#EDEFEA] dark:border-[#21252B]">
              {selectedNode.filePath && (
                <div className={fieldHighlightClass('filePath')}>
                  <div className="text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0] mb-0.5">
                    Source module
                  </div>
                  <div className="text-xs font-mono text-[#141917] dark:text-[#D6DCE5]">
                    {selectedNode.filePath}
                  </div>
                </div>
              )}
              {selectedNode.endpoint && (
                <div
                  className={
                    isFieldChanged('endpoint') || isFieldChanged('method')
                      ? fieldHighlightClass('endpoint') || fieldHighlightClass('method')
                      : ''
                  }
                >
                  <div className="text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0] mb-1">
                    Endpoint
                  </div>
                  <div className="px-3 py-2 rounded-md bg-[#F6F7F5] dark:bg-[#111315] border border-[#D9DDD6] dark:border-[#2D323B] font-mono text-xs text-[#141917] dark:text-[#EAECEF] break-all">
                    {selectedNode.method && (
                      <span className="font-semibold text-[#0F52BA] dark:text-[#5CA3FF] mr-2">
                        {selectedNode.method}
                      </span>
                    )}
                    {selectedNode.endpoint}
                  </div>
                </div>
              )}
              {selectedNode.auth && (
                <div className={fieldHighlightClass('auth')}>
                  <div className="text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0] mb-0.5">
                    Security and headers
                  </div>
                  <div className="text-xs font-mono text-[#141917] dark:text-[#D6DCE5]">
                    {selectedNode.auth}
                  </div>
                </div>
              )}
              {selectedNode.trigger && (
                <div className={fieldHighlightClass('trigger')}>
                  <div className="text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0] mb-0.5">
                    User trigger
                  </div>
                  <div className="text-xs text-[#141917] dark:text-[#D6DCE5] leading-relaxed">
                    {selectedNode.trigger}
                  </div>
                </div>
              )}
              {selectedNode.recovery && (
                <div className={fieldHighlightClass('recovery')}>
                  <div className="text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0] mb-0.5">
                    Recovery / action
                  </div>
                  <div className="text-xs text-[#141917] dark:text-[#D6DCE5] leading-relaxed">
                    {selectedNode.recovery}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Request Payload */}
          {selectedNode.payload && (
            <div
              className={`pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] ${fieldHighlightClass('payload')}`}
            >
              <CopyCodeBlock
                title="Request Payload"
                code={selectedNode.payload}
                codeLanguage={selectedNode.payloadLanguage}
              />
            </div>
          )}

          {/* Expected Response */}
          {selectedNode.response && (
            <div
              className={`pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] ${fieldHighlightClass('response')}`}
            >
              <CopyCodeBlock
                title="Expected Response"
                code={selectedNode.response}
                codeLanguage={selectedNode.responseLanguage}
              />
            </div>
          )}

          {/* Parsing & Transformation Rules */}
          {selectedNode.parsingRules.length > 0 && (
            <div
              className={`pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] space-y-2 ${fieldHighlightClass('parsingRules')}`}
            >
              <div className="text-xs font-semibold text-[#141917] dark:text-[#EAECEF]">
                Response Parsing
              </div>
              <ul className="space-y-1.5">
                {selectedNode.parsingRules.map((rule, idx) => (
                  <li
                    key={idx}
                    className="text-xs font-mono text-[#141917] dark:text-[#D6DCE5] bg-[#F6F7F5] dark:bg-[#111315] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md px-3 py-2 leading-relaxed"
                  >
                    {rule}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Display / UI Rules */}
          {selectedNode.displayRules.length > 0 && (
            <div
              className={`pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] space-y-2 ${fieldHighlightClass('displayRules')}`}
            >
              <div className="text-xs font-semibold text-[#141917] dark:text-[#EAECEF]">
                UI Display Rules
              </div>
              <ul className="space-y-1.5 list-disc pl-4 text-xs text-[#5B645E] dark:text-[#8E96A0] leading-relaxed">
                {selectedNode.displayRules.map((rule, idx) => (
                  <li key={idx}>{rule}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Error Cases */}
          {selectedNode.errorCases.length > 0 && (
            <div
              className={`pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] space-y-2.5 ${fieldHighlightClass('errorCases')}`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C2272D] dark:text-[#F06469]">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Documented Error States ({selectedNode.errorCases.length})</span>
              </div>
              <div className="divide-y divide-[#EDEFEA] dark:divide-[#21252B] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md overflow-hidden">
                {selectedNode.errorCases.map((err, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-[#FAFBF9] dark:bg-[#14171A] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#C2272D] dark:text-[#F06469] tabular-nums">
                        {err.statusCode} {err.code}
                      </span>
                      {err.targetNodeId && (
                        <button
                          type="button"
                          onClick={() => onSelectNode(err.targetNodeId!)}
                          className="text-[11px] font-medium text-[#0F52BA] dark:text-[#5CA3FF] hover:underline whitespace-nowrap"
                        >
                          Inspect handler
                        </button>
                      )}
                    </div>
                    <p className="text-[#5B645E] dark:text-[#8E96A0] leading-snug">
                      {err.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Code Snippet if present */}
          {selectedNode.snippet && (
            <div
              className={`pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] ${fieldHighlightClass('snippet')}`}
            >
              <CopyCodeBlock
                title="Code Snippet"
                code={selectedNode.snippet}
                codeLanguage={selectedNode.snippetLanguage}
              />
            </div>
          )}

          {/* Quick links to populate any metadata fields or sections left empty */}
          {canEditNode &&
            !editingNode &&
            (hasMissingMetadata || hasMissingContracts || hasMissingRules) && (
              <div className="pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] space-y-2">
                <div className="text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0]">
                  Add missing fields
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {hasMissingMetadata && (
                    <button
                      type="button"
                      onClick={() => startEditingNode('basics')}
                      className="h-7 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#14171A] text-[11px] font-medium text-[#0F52BA] dark:text-[#5CA3FF] hover:bg-[#EBF2FC] dark:hover:bg-[#17243A] transition-colors cursor-pointer"
                    >
                      + Metadata
                    </button>
                  )}
                  {hasMissingContracts && (
                    <button
                      type="button"
                      onClick={() => startEditingNode('contracts')}
                      className="h-7 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#14171A] text-[11px] font-medium text-[#0F52BA] dark:text-[#5CA3FF] hover:bg-[#EBF2FC] dark:hover:bg-[#17243A] transition-colors cursor-pointer"
                    >
                      + Payload & Code
                    </button>
                  )}
                  {hasMissingRules && (
                    <button
                      type="button"
                      onClick={() => startEditingNode('rules')}
                      className="h-7 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#14171A] text-[11px] font-medium text-[#0F52BA] dark:text-[#5CA3FF] hover:bg-[#EBF2FC] dark:hover:bg-[#17243A] transition-colors cursor-pointer"
                    >
                      + Rules & Errors
                    </button>
                  )}
                </div>
              </div>
            )}

          {/* Connected Edges */}
          {(incoming.length > 0 || outgoing.length > 0) && (
            <div className="pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] space-y-3">
              <div className="text-xs font-semibold text-[#141917] dark:text-[#EAECEF]">
                Connections
              </div>

              {incoming.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] text-[#5B645E] dark:text-[#8E96A0]">
                    Triggered by
                  </div>
                  {incoming.map((edge) => (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => onSelectNode(edge.source)}
                      className="w-full text-left px-3 py-2 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] hover:bg-[#F6F7F5] dark:hover:bg-[#21252B] flex items-center justify-between gap-2 text-xs transition-colors"
                    >
                      <span className="font-mono text-[#141917] dark:text-[#EAECEF] truncate">
                        {edge.source}
                      </span>
                      <span className="text-[11px] text-[#5B645E] dark:text-[#8E96A0] truncate">
                        {edge.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {outgoing.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] text-[#5B645E] dark:text-[#8E96A0]">
                    Routes to
                  </div>
                  {outgoing.map((edge) => (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => onSelectNode(edge.target)}
                      className="w-full text-left px-3 py-2 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] hover:bg-[#F6F7F5] dark:hover:bg-[#21252B] flex items-center justify-between gap-2 text-xs transition-colors"
                    >
                      <span className="font-mono text-[#141917] dark:text-[#EAECEF] truncate">
                        {edge.target}
                      </span>
                      <span
                        className={`text-[11px] truncate ${
                          edge.kind === 'error'
                            ? 'text-[#C2272D] dark:text-[#F06469] font-medium'
                            : 'text-[#5B645E] dark:text-[#8E96A0]'
                        }`}
                      >
                        {edge.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    );
  }

  // Default Feature Architecture Overview (quiet, breathable hierarchy)
  const endpointCount = workflow.nodes.filter((n) => n.type === 'endpoint').length;
  const errorNodeCount = workflow.nodes.filter((n) => n.type === 'error').length;

  return (
    <aside className="h-full flex flex-col bg-white dark:bg-[#181B1F] overflow-y-auto">
      <div className="p-5 space-y-6">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="text-xs text-[#5B645E] dark:text-[#8E96A0]">
              {workflow.metadata.domain}
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="-mt-1 -mr-1.5 p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors shrink-0"
                aria-label="Close inspector panel"
                title="Close inspector panel"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <h2 className="text-lg font-semibold text-[#141917] dark:text-[#EAECEF] leading-snug">
            {workflow.metadata.title}
          </h2>
          {workflow.metadata.overview && (
            <p className="text-[13px] text-[#5B645E] dark:text-[#8E96A0] leading-relaxed pt-1">
              {workflow.metadata.overview}
            </p>
          )}
        </div>

        {/* Clean unboxed summary figures */}
        <div className="grid grid-cols-3 gap-4 py-4 border-y border-[#EDEFEA] dark:border-[#21252B]">
          <div>
            <div className="text-[11px] text-[#5B645E] dark:text-[#8E96A0]">Steps</div>
            <div className="text-lg font-semibold tabular-nums text-[#141917] dark:text-[#EAECEF] mt-0.5 font-display">
              {workflow.nodes.length}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#5B645E] dark:text-[#8E96A0]">Endpoints</div>
            <div className="text-lg font-semibold tabular-nums text-[#0F52BA] dark:text-[#5CA3FF] mt-0.5 font-display">
              {endpointCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#5B645E] dark:text-[#8E96A0]">Error paths</div>
            <div className="text-lg font-semibold tabular-nums text-[#C2272D] dark:text-[#F06469] mt-0.5 font-display">
              {errorNodeCount}
            </div>
          </div>
        </div>

        {/* Changes vs Original summary when highlighting is active */}
        {highlightChanges && workflowDiff && workflowDiff.hasChanges && (
          <div className="p-3.5 rounded-md border border-[#BEE0CD] dark:border-[#234C3A] bg-[#EFF8F3] dark:bg-[#12261E] space-y-2 text-xs">
            <div className="font-semibold text-[#157347] dark:text-[#48B884]">
              Changes vs original
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] tabular-nums text-[#355A47] dark:text-[#A3E0C0]">
              {workflowDiff.addedNodeIds.size > 0 && (
                <span>+{workflowDiff.addedNodeIds.size} nodes added</span>
              )}
              {workflowDiff.modifiedNodeIds.size > 0 && (
                <span className="text-[#A86400] dark:text-[#E2A23B]">
                  ~{workflowDiff.modifiedNodeIds.size} edited
                </span>
              )}
              {workflowDiff.removedNodes.length > 0 && (
                <span className="text-[#C2272D] dark:text-[#F06469]">
                  −{workflowDiff.removedNodes.length} removed
                </span>
              )}
              {workflowDiff.addedEdgeKeys.size > 0 && (
                <span>+{workflowDiff.addedEdgeKeys.size} edges added</span>
              )}
              {workflowDiff.removedEdges.length > 0 && (
                <span className="text-[#C2272D] dark:text-[#F06469]">
                  −{workflowDiff.removedEdges.length} edges removed
                </span>
              )}
            </div>
            {workflowDiff.removedNodes.length > 0 && (
              <div className="pt-1 border-t border-[#BEE0CD]/70 dark:border-[#234C3A] space-y-1">
                {workflowDiff.removedNodes.map((n) => (
                  <div
                    key={n.id}
                    className="text-[11px] text-[#931B20] dark:text-[#F8A5A8] line-through truncate"
                  >
                    {n.title} ({n.id})
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Flat hairline-divided node directory (no nested box inside box) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#141917] dark:text-[#EAECEF]">
              Workflow steps
            </span>
            <span className="text-[11px] text-[#5B645E] dark:text-[#8E96A0]">
              Select a step to inspect
            </span>
          </div>

          <div className="divide-y divide-[#EDEFEA] dark:divide-[#21252B] border-t border-[#EDEFEA] dark:border-[#21252B]">
            {workflow.nodes.map((node) => {
              const rowDiff =
                highlightChanges && workflowDiff
                  ? workflowDiff.addedNodeIds.has(node.id)
                    ? 'added'
                    : workflowDiff.modifiedNodeIds.has(node.id)
                      ? 'modified'
                      : null
                  : null;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onSelectNode(node.id)}
                  className="w-full text-left py-2.5 px-1 hover:bg-[#F6F7F5] dark:hover:bg-[#21252B] flex items-center justify-between gap-2 transition-colors rounded"
                >
                  <span className="text-xs font-medium text-[#141917] dark:text-[#EAECEF] truncate flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{node.title}</span>
                    {rowDiff && (
                      <span
                        className={`text-[9px] font-semibold uppercase px-1 py-0.5 rounded shrink-0 ${
                          rowDiff === 'added'
                            ? 'bg-[#157347] dark:bg-[#2F9E68] text-white'
                            : 'bg-[#A86400] dark:bg-[#C68A1E] text-white'
                        }`}
                      >
                        {rowDiff === 'added' ? 'New' : 'Edited'}
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[11px] shrink-0 ${
                      node.type === 'error'
                        ? 'text-[#C2272D] dark:text-[#F06469] font-medium'
                        : node.type === 'endpoint'
                          ? 'text-[#0F52BA] dark:text-[#5CA3FF] font-medium'
                          : 'text-[#5B645E] dark:text-[#8E96A0]'
                    }`}
                  >
                    {NODE_TYPE_LABELS[node.type] ?? node.type}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-xs text-[#5B645E] dark:text-[#8E96A0] pt-3 border-t border-[#EDEFEA] dark:border-[#21252B] flex items-center justify-between">
          <span>Owner</span>
          <span className="font-medium text-[#141917] dark:text-[#EAECEF]">
            {workflow.metadata.owner}
          </span>
        </div>
      </div>
    </aside>
  );
}
