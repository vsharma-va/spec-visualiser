import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  Check,
  Copy,
  PanelRightClose,
  X,
} from 'lucide-react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import {
  oneDark,
  oneLight,
} from 'react-syntax-highlighter/dist/esm/styles/prism';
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
  onClose,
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
      <aside className="h-full flex flex-col bg-white dark:bg-[#181B1F] overflow-y-auto">
        <div className="px-5 py-4 border-b border-[#D9DDD6] dark:border-[#2D323B] flex items-start justify-between gap-3">
          <div>
            <div className="text-xs text-[#5B645E] dark:text-[#8E96A0] tabular-nums">
              Flow transition at line {selectedEdge.lineNumber}
            </div>
            <h2 className="text-base font-semibold text-[#141917] dark:text-[#EAECEF] mt-1 leading-snug">
              {selectedEdge.label}
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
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

    return (
      <aside className="h-full flex flex-col bg-white dark:bg-[#181B1F] overflow-y-auto">
        <div className="px-5 py-4 border-b border-[#D9DDD6] dark:border-[#2D323B] flex items-start justify-between gap-3 bg-white dark:bg-[#181B1F] sticky top-0 z-10">
          <div className="min-w-0 space-y-1">
            <div className="text-xs font-medium text-[#5B645E] dark:text-[#8E96A0] tabular-nums">
              {NODE_TYPE_LABELS[selectedNode.type] ?? selectedNode.type} at line {selectedNode.lineNumber}
            </div>
            <h2 className="text-base font-semibold text-[#141917] dark:text-[#EAECEF] leading-snug">
              {selectedNode.title}
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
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
          {selectedNode.summary && (
            <p className="text-[13px] text-[#5B645E] dark:text-[#8E96A0] leading-relaxed">
              {selectedNode.summary}
            </p>
          )}

          {/* Endpoint / Trigger / Auth Details */}
          {(selectedNode.endpoint || selectedNode.trigger || selectedNode.auth || selectedNode.filePath) && (
            <div className="space-y-3 pt-4 border-t border-[#EDEFEA] dark:border-[#21252B]">
              {selectedNode.filePath && (
                <div>
                  <div className="text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0] mb-0.5">
                    Source module
                  </div>
                  <div className="text-xs font-mono text-[#141917] dark:text-[#D6DCE5]">
                    {selectedNode.filePath}
                  </div>
                </div>
              )}
              {selectedNode.endpoint && (
                <div>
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
                <div>
                  <div className="text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0] mb-0.5">
                    Security and headers
                  </div>
                  <div className="text-xs font-mono text-[#141917] dark:text-[#D6DCE5]">
                    {selectedNode.auth}
                  </div>
                </div>
              )}
              {selectedNode.trigger && (
                <div>
                  <div className="text-[11px] font-medium text-[#5B645E] dark:text-[#8E96A0] mb-0.5">
                    User trigger
                  </div>
                  <div className="text-xs text-[#141917] dark:text-[#D6DCE5] leading-relaxed">
                    {selectedNode.trigger}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Request Payload */}
          {selectedNode.payload && (
            <div className="pt-4 border-t border-[#EDEFEA] dark:border-[#21252B]">
              <CopyCodeBlock
                title="Request Payload"
                code={selectedNode.payload}
                codeLanguage={selectedNode.payloadLanguage}
              />
            </div>
          )}

          {/* Expected Response */}
          {selectedNode.response && (
            <div className="pt-4 border-t border-[#EDEFEA] dark:border-[#21252B]">
              <CopyCodeBlock
                title="Expected Response"
                code={selectedNode.response}
                codeLanguage={selectedNode.responseLanguage}
              />
            </div>
          )}

          {/* Parsing & Transformation Rules */}
          {selectedNode.parsingRules.length > 0 && (
            <div className="pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] space-y-2">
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
            <div className="pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] space-y-2">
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
            <div className="pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] space-y-2.5">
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
            <div className="pt-4 border-t border-[#EDEFEA] dark:border-[#21252B]">
              <CopyCodeBlock
                title="Code Snippet"
                code={selectedNode.snippet}
                codeLanguage={selectedNode.snippetLanguage}
              />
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
            {workflow.nodes.map((node) => (
              <button
                key={node.id}
                type="button"
                onClick={() => onSelectNode(node.id)}
                className="w-full text-left py-2.5 px-1 hover:bg-[#F6F7F5] dark:hover:bg-[#21252B] flex items-center justify-between gap-3 transition-colors rounded"
              >
                <span className="text-xs font-medium text-[#141917] dark:text-[#EAECEF] truncate">
                  {node.title}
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
            ))}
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
