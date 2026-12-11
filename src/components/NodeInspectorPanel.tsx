import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  GitBranch,
  Layers,
  X,
} from 'lucide-react';
import {
  ParsedWorkflow,
  WorkflowEdgeSpec,
  WorkflowNodeSpec,
} from '../types/workflow';

interface NodeInspectorPanelProps {
  workflow: ParsedWorkflow;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
}

function CopyCodeBlock({
  title,
  code,
}: {
  title: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-800">{title}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-600" />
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
      <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto tabular-nums">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function NodeInspectorPanel({
  workflow,
  selectedNodeId,
  selectedEdgeId,
  onSelectNode,
  onSelectEdge,
}: NodeInspectorPanelProps) {
  const selectedNode: WorkflowNodeSpec | undefined = workflow.nodes.find(
    (n) => n.id === selectedNodeId
  );
  const selectedEdge: WorkflowEdgeSpec | undefined = workflow.edges.find(
    (e) => e.id === selectedEdgeId
  );

  // Edge Inspector View
  if (selectedEdge) {
    const sourceNode = workflow.nodes.find((n) => n.id === selectedEdge.source);
    const targetNode = workflow.nodes.find((n) => n.id === selectedEdge.target);

    return (
      <aside className="h-full flex flex-col bg-white border-l border-slate-200 overflow-y-auto">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Flow Transition · Line {selectedEdge.lineNumber}
            </div>
            <h2 className="text-sm font-semibold text-slate-900 mt-0.5">
              {selectedEdge.label}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onSelectEdge(null)}
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/60 hover:text-slate-900 transition-colors"
            aria-label="Close edge inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-5">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              Transition Type
            </div>
            <div className="text-sm font-semibold text-slate-900 capitalize">
              {selectedEdge.kind === 'error'
                ? 'Error / Failure Path'
                : selectedEdge.kind === 'success'
                  ? '2xx Success Response'
                  : selectedEdge.kind === 'async'
                    ? 'Async / Retry Path'
                    : 'Primary Data Flow'}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-100">
            <div className="text-xs font-medium text-slate-500">
              Connected Nodes
            </div>
            {sourceNode && (
              <button
                type="button"
                onClick={() => {
                  onSelectEdge(null);
                  onSelectNode(sourceNode.id);
                }}
                className="w-full text-left p-2.5 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors"
              >
                <div className="text-[11px] text-slate-500">From</div>
                <div className="text-xs font-semibold text-slate-900 mt-0.5">
                  {sourceNode.title}
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  {sourceNode.id}
                </div>
              </button>
            )}
            <div className="flex justify-center text-slate-400">
              <ArrowRight className="w-4 h-4 rotate-90" />
            </div>
            {targetNode && (
              <button
                type="button"
                onClick={() => {
                  onSelectEdge(null);
                  onSelectNode(targetNode.id);
                }}
                className="w-full text-left p-2.5 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors"
              >
                <div className="text-[11px] text-slate-500">To</div>
                <div className="text-xs font-semibold text-slate-900 mt-0.5">
                  {targetNode.title}
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  {targetNode.id}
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

    return (
      <aside className="h-full flex flex-col bg-white border-l border-slate-200 overflow-y-auto">
        <div className="px-4 py-3 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70 sticky top-0 z-10">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
              <span className="font-medium uppercase tracking-wide text-slate-700">
                {selectedNode.type}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono truncate">{selectedNode.id}</span>
              <span aria-hidden="true">·</span>
              <span>L{selectedNode.lineNumber}</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 mt-0.5 leading-snug">
              {selectedNode.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onSelectNode(null)}
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/60 hover:text-slate-900 transition-colors shrink-0"
            aria-label="Close node inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-5">
          {selectedNode.summary && (
            <p className="text-xs text-slate-700 leading-relaxed">
              {selectedNode.summary}
            </p>
          )}

          {/* Endpoint / Trigger / Auth Details */}
          {(selectedNode.endpoint || selectedNode.trigger || selectedNode.auth) && (
            <div className="space-y-2.5 pt-3 border-t border-slate-100">
              {selectedNode.endpoint && (
                <div>
                  <div className="text-[11px] font-medium text-slate-500 mb-1">
                    Endpoint
                  </div>
                  <div className="px-2.5 py-1.5 rounded-md bg-slate-50 border border-slate-200 font-mono text-xs text-slate-900 break-all">
                    {selectedNode.method && (
                      <span className="font-semibold text-blue-700 mr-2">
                        {selectedNode.method}
                      </span>
                    )}
                    {selectedNode.endpoint}
                  </div>
                </div>
              )}
              {selectedNode.auth && (
                <div>
                  <div className="text-[11px] font-medium text-slate-500 mb-0.5">
                    Security & Headers
                  </div>
                  <div className="text-xs font-mono text-slate-700">
                    {selectedNode.auth}
                  </div>
                </div>
              )}
              {selectedNode.trigger && (
                <div>
                  <div className="text-[11px] font-medium text-slate-500 mb-0.5">
                    UI Trigger
                  </div>
                  <div className="text-xs text-slate-700">
                    {selectedNode.trigger}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Request Payload */}
          {selectedNode.payload && (
            <div className="pt-3 border-t border-slate-100">
              <CopyCodeBlock
                title="Request Payload"
                code={selectedNode.payload}
              />
            </div>
          )}

          {/* Expected Response */}
          {selectedNode.response && (
            <div className="pt-3 border-t border-slate-100">
              <CopyCodeBlock
                title="Expected Response"
                code={selectedNode.response}
              />
            </div>
          )}

          {/* Parsing & Transformation Rules */}
          {selectedNode.parsingRules.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-xs font-semibold text-slate-800">
                Response Parsing & Mapping
              </div>
              <ul className="space-y-1.5">
                {selectedNode.parsingRules.map((rule, idx) => (
                  <li
                    key={idx}
                    className="text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200/80 rounded-md px-2.5 py-1.5 leading-relaxed"
                  >
                    {rule}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Display / UI Rules */}
          {selectedNode.displayRules.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-xs font-semibold text-slate-800">
                UI Display & State Rules
              </div>
              <ul className="space-y-1.5 list-disc pl-4 text-xs text-slate-700 leading-relaxed">
                {selectedNode.displayRules.map((rule, idx) => (
                  <li key={idx}>{rule}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Error Cases */}
          {selectedNode.errorCases.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                <span>Documented Error States ({selectedNode.errorCases.length})</span>
              </div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                {selectedNode.errorCases.map((err, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 bg-white text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-red-700 tabular-nums">
                        {err.statusCode} · {err.code}
                      </span>
                      {err.targetNodeId && (
                        <button
                          type="button"
                          onClick={() => onSelectNode(err.targetNodeId!)}
                          className="text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap"
                        >
                          Inspect handler →
                        </button>
                      )}
                    </div>
                    <p className="text-slate-600 leading-snug">
                      {err.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Connected Edges */}
          {(incoming.length > 0 || outgoing.length > 0) && (
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="text-xs font-semibold text-slate-800">
                Graph Connections
              </div>

              {incoming.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-500">
                    Triggered By ({incoming.length})
                  </div>
                  {incoming.map((edge) => (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => onSelectNode(edge.source)}
                      className="w-full text-left px-2.5 py-2 rounded-md border border-slate-200 hover:bg-slate-50 flex items-center justify-between gap-2 text-xs transition-colors"
                    >
                      <span className="font-mono text-slate-800 truncate">
                        {edge.source}
                      </span>
                      <span className="text-[11px] text-slate-500 truncate">
                        {edge.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {outgoing.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-500">
                    Routes To ({outgoing.length})
                  </div>
                  {outgoing.map((edge) => (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => onSelectNode(edge.target)}
                      className="w-full text-left px-2.5 py-2 rounded-md border border-slate-200 hover:bg-slate-50 flex items-center justify-between gap-2 text-xs transition-colors"
                    >
                      <span className="font-mono text-slate-800 truncate">
                        {edge.target}
                      </span>
                      <span
                        className={`text-[11px] truncate ${
                          edge.kind === 'error'
                            ? 'text-red-700 font-medium'
                            : 'text-slate-500'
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

  // Default Feature Architecture Overview (when no node/edge selected)
  const endpointCount = workflow.nodes.filter((n) => n.type === 'endpoint').length;
  const errorNodeCount = workflow.nodes.filter((n) => n.type === 'error').length;

  return (
    <aside className="h-full flex flex-col bg-white border-l border-slate-200 overflow-y-auto">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <span>{workflow.metadata.feature}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{workflow.metadata.domain}</span>
        </div>
        <h2 className="text-sm font-semibold text-slate-900 mt-0.5 leading-snug">
          {workflow.metadata.title}
        </h2>
      </div>

      <div className="p-4 space-y-5">
        {workflow.metadata.overview && (
          <p className="text-xs text-slate-600 leading-relaxed">
            {workflow.metadata.overview}
          </p>
        )}

        {/* Feature Summary Metrics (Clean unboxed tabular grid) */}
        <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-100">
          <div>
            <div className="text-[11px] text-slate-500">Nodes</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
              {workflow.nodes.length}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Endpoints</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-blue-700">
              {endpointCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Error States</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-red-700">
              {errorNodeCount}
            </div>
          </div>
        </div>

        {/* Clickable Node Directory */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              Architecture Nodes
            </span>
            <span className="text-[11px] text-slate-500">Click to inspect</span>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
            {workflow.nodes.map((node) => (
              <button
                key={node.id}
                type="button"
                onClick={() => onSelectNode(node.id)}
                className="w-full text-left px-3 py-2.5 bg-white hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900 truncate">
                    {node.title}
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                    <span
                      className={
                        node.type === 'error'
                          ? 'text-red-700 font-medium'
                          : node.type === 'endpoint'
                            ? 'text-blue-700 font-medium'
                            : 'text-slate-600'
                      }
                    >
                      {node.type}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono truncate">{node.id}</span>
                  </div>
                </div>
                <GitBranch className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>

        <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 flex items-center justify-between">
          <span>Pod Owner</span>
          <span className="font-medium text-slate-700">
            {workflow.metadata.owner}
          </span>
        </div>
      </div>
    </aside>
  );
}
