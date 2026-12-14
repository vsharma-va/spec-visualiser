import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import {
  NodeErrorCase,
  WorkflowNodeSpec,
  WorkflowNodeType,
} from "../../types/workflow";
import {
  generateUniqueNodeId,
  NewNodeInput,
  NodeDetailsUpdate,
  slugifyNodeId,
} from "./markdownMutator";
import {
  HTTP_METHODS,
  NODE_TYPE_OPTION_MAP,
  WORKFLOW_NODE_TYPE_OPTIONS,
} from "./nodeTypeConfig";

export type NodeModalTab = "basics" | "contracts" | "rules";

const CODE_LANGUAGES = ["json", "typescript", "javascript", "yaml", "sql", "text"] as const;

interface NodeCreateModalProps {
  open: boolean;
  initialType: WorkflowNodeType;
  initialTab?: NodeModalTab;
  editingNode?: WorkflowNodeSpec | null;
  existingNodeIds: string[];
  onSubmit: (input: NewNodeInput) => void;
  onSubmitEdit?: (nodeId: string, updates: NodeDetailsUpdate) => void;
  onCancel: () => void;
}

export function NodeCreateModal({
  open,
  initialType,
  initialTab = "basics",
  editingNode = null,
  existingNodeIds,
  onSubmit,
  onSubmitEdit,
  onCancel,
}: NodeCreateModalProps) {
  const isEditing = Boolean(editingNode);
  const [activeTab, setActiveTab] = useState<NodeModalTab>(initialTab);

  // Core metadata fields
  const [type, setType] = useState<WorkflowNodeType>(initialType);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [customId, setCustomId] = useState("");
  const [filePath, setFilePath] = useState("");
  const [trigger, setTrigger] = useState("");
  const [method, setMethod] = useState<string>("POST");
  const [endpoint, setEndpoint] = useState("");
  const [auth, setAuth] = useState("");
  const [recovery, setRecovery] = useState("");

  // Payload, response & snippet subsections
  const [payload, setPayload] = useState("");
  const [payloadLanguage, setPayloadLanguage] = useState<string>("json");
  const [response, setResponse] = useState("");
  const [responseLanguage, setResponseLanguage] = useState<string>("json");
  const [snippet, setSnippet] = useState("");
  const [snippetLanguage, setSnippetLanguage] = useState<string>("typescript");

  // Rules & error case subsections
  const [parsingText, setParsingText] = useState("");
  const [displayText, setDisplayText] = useState("");
  const [errorCases, setErrorCases] = useState<NodeErrorCase[]>([]);

  const [error, setError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    if (editingNode) {
      setType(editingNode.type);
      setTitle(editingNode.title);
      setSummary(editingNode.summary);
      setCustomId(editingNode.id);
      setFilePath(editingNode.filePath || "");
      setTrigger(editingNode.trigger || "");
      setMethod(editingNode.method || "POST");
      setEndpoint(editingNode.endpoint || "");
      setAuth(editingNode.auth || "");
      setRecovery(editingNode.recovery || "");
      setPayload(editingNode.payload || "");
      setPayloadLanguage(editingNode.payloadLanguage || "json");
      setResponse(editingNode.response || "");
      setResponseLanguage(editingNode.responseLanguage || "json");
      setSnippet(editingNode.snippet || "");
      setSnippetLanguage(editingNode.snippetLanguage || "typescript");
      setParsingText(editingNode.parsingRules.join("\n"));
      setDisplayText(editingNode.displayRules.join("\n"));
      setErrorCases(
        editingNode.errorCases.map((err) => ({
          statusCode: err.statusCode,
          code: err.code,
          targetNodeId: err.targetNodeId ?? "",
          description: err.description,
          recoveryAction: err.recoveryAction ?? "",
        })),
      );
    } else {
      setType(initialType);
      setTitle("");
      setSummary("");
      setCustomId("");
      setFilePath("");
      setTrigger("");
      setMethod("POST");
      setEndpoint("");
      setAuth("");
      setRecovery("");
      setPayload("");
      setPayloadLanguage("json");
      setResponse("");
      setResponseLanguage("json");
      setSnippet("");
      setSnippetLanguage("typescript");
      setParsingText("");
      setDisplayText("");
      setErrorCases([]);
    }
    setError(null);
    const timer = window.setTimeout(() => {
      if (initialTab === "basics") {
        titleInputRef.current?.focus();
      }
    }, 10);
    return () => window.clearTimeout(timer);
  }, [open, initialType, initialTab, editingNode]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onCancel]);

  const previewNodeId = useMemo(
    () =>
      editingNode
        ? editingNode.id
        : generateUniqueNodeId(
            type,
            existingNodeIds,
            customId.trim() ||
              title.trim() ||
              NODE_TYPE_OPTION_MAP[type].defaultTitle,
          ),
    [editingNode, type, existingNodeIds, customId, title],
  );

  const selectableTargetNodeIds = useMemo(
    () =>
      editingNode
        ? existingNodeIds.filter((id) => id !== editingNode.id)
        : existingNodeIds,
    [editingNode, existingNodeIds],
  );

  if (!open) return null;

  const option = NODE_TYPE_OPTION_MAP[type];
  const Icon = option.icon;

  const filledContractsCount = [payload, response, snippet].filter(
    (v) => v.trim().length > 0,
  ).length;
  const filledRulesCount =
    (parsingText.trim() ? 1 : 0) +
    (displayText.trim() ? 1 : 0) +
    errorCases.filter(
      (e) => e.statusCode.trim() || e.code.trim() || e.description.trim(),
    ).length;

  const handleAddErrorCase = () => {
    setErrorCases((prev) => [
      ...prev,
      {
        statusCode: "422",
        code: "",
        targetNodeId: "",
        description: "",
        recoveryAction: "",
      },
    ]);
  };

  const handleUpdateErrorCase = (
    index: number,
    patch: Partial<NodeErrorCase>,
  ) => {
    setErrorCases((prev) =>
      prev.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  };

  const handleRemoveErrorCase = (index: number) => {
    setErrorCases((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setActiveTab("basics");
      setError("Please enter a node title.");
      window.setTimeout(() => titleInputRef.current?.focus(), 10);
      return;
    }
    setError(null);

    const parsingRules = parsingText
      .split("\n")
      .map((line) => line.replace(/^[-*]\s+/, "").trim())
      .filter(Boolean);
    const displayRules = displayText
      .split("\n")
      .map((line) => line.replace(/^[-*]\s+/, "").trim())
      .filter(Boolean);
    const validErrorCases = errorCases
      .map((row) => ({
        statusCode: row.statusCode.trim(),
        code: row.code.trim(),
        targetNodeId: row.targetNodeId?.trim() || undefined,
        description: row.description.trim(),
        recoveryAction: row.recoveryAction?.trim() || undefined,
      }))
      .filter((row) => row.statusCode || row.code || row.description);

    if (editingNode && onSubmitEdit) {
      onSubmitEdit(editingNode.id, {
        type,
        title: trimmedTitle,
        summary: summary.trim(),
        filePath: filePath.trim(),
        trigger: trigger.trim(),
        method: type === "endpoint" || endpoint.trim() ? method : "",
        endpoint: endpoint.trim(),
        auth: auth.trim(),
        recovery: recovery.trim(),
        payload: payload.trim(),
        payloadLanguage,
        response: response.trim(),
        responseLanguage,
        parsingRules,
        displayRules,
        errorCases: validErrorCases,
        snippet: snippet.trim(),
        snippetLanguage,
      });
      return;
    }

    onSubmit({
      type,
      title: trimmedTitle,
      summary: summary.trim(),
      customId: customId.trim() ? slugifyNodeId(customId) : undefined,
      filePath: filePath.trim() || undefined,
      trigger: trigger.trim() || undefined,
      method: type === "endpoint" || endpoint.trim() ? method : undefined,
      endpoint: endpoint.trim() || undefined,
      auth: auth.trim() || undefined,
      recovery: recovery.trim() || undefined,
      payload: payload.trim() || undefined,
      payloadLanguage: payload.trim() ? payloadLanguage : undefined,
      response: response.trim() || undefined,
      responseLanguage: response.trim() ? responseLanguage : undefined,
      parsingRules: parsingRules.length > 0 ? parsingRules : undefined,
      displayRules: displayRules.length > 0 ? displayRules : undefined,
      errorCases: validErrorCases.length > 0 ? validErrorCases : undefined,
      snippet: snippet.trim() || undefined,
      snippetLanguage: snippet.trim() ? snippetLanguage : undefined,
    });
  };

  const inputClass =
    "w-full h-9 px-3 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] text-xs text-[#141917] dark:text-[#EAECEF] placeholder:text-[#8E96A0] focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30";
  const labelClass =
    "block text-[11px] font-medium text-[#141917] dark:text-[#EAECEF]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141917]/35 dark:bg-black/60 backdrop-blur-[1.5px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-node-dialog-title"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-lg border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#D9DDD6] dark:border-[#2D323B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${option.accentBg} ${option.accentText}`}
            >
              <Icon className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="create-node-dialog-title"
                className="text-sm font-semibold text-[#141917] dark:text-[#EAECEF] font-display"
              >
                {isEditing ? `Edit ${option.label}` : `Add ${option.label}`}
              </h2>
              <p className="text-[11px] text-[#5B645E] dark:text-[#8E96A0] truncate">
                Saves to a local draft copy — original markdown stays unchanged
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={isEditing ? "Cancel editing node" : "Cancel adding node"}
            className="p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div
          className="px-5 border-b border-[#D9DDD6] dark:border-[#2D323B] flex items-center gap-5 bg-[#FAFBF9] dark:bg-[#14171A] shrink-0"
          role="tablist"
          aria-label="Node metadata sections"
        >
          {(
            [
              { id: "basics", label: "Basics & Metadata", count: 0 },
              {
                id: "contracts",
                label: "Payload & Code",
                count: filledContractsCount,
              },
              {
                id: "rules",
                label: "Rules & Errors",
                count: filledRulesCount,
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? "border-[#0F52BA] dark:border-[#5CA3FF] text-[#141917] dark:text-[#EAECEF]"
                    : "border-transparent text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF]"
                }`}
              >
                {tab.label}
                {tab.count > 0 && (
                  <span className="text-[10px] tabular-nums px-1.5 py-0.5 rounded bg-[#EBF2FC] dark:bg-[#17243A] text-[#0F52BA] dark:text-[#8BBFFF]">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {activeTab === "basics" && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="new-node-type" className={labelClass}>
                      Node type
                    </label>
                    <select
                      id="new-node-type"
                      value={type}
                      onChange={(e) =>
                        setType(e.target.value as WorkflowNodeType)
                      }
                      className={inputClass}
                    >
                      {WORKFLOW_NODE_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.type} value={opt.type}>
                          {opt.label} — {opt.shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="new-node-title" className={labelClass}>
                      Title
                    </label>
                    <input
                      ref={titleInputRef}
                      id="new-node-title"
                      type="text"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder={option.defaultTitle}
                      className={inputClass}
                    />
                    {error && (
                      <p className="text-[11px] text-[#C2272D] dark:text-[#F06469]">
                        {error}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="new-node-description" className={labelClass}>
                    Description / summary
                  </label>
                  <textarea
                    id="new-node-description"
                    rows={3}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Explain what this step does, rules it enforces, or how it behaves."
                    className="w-full px-3 py-2 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] text-xs text-[#141917] dark:text-[#EAECEF] placeholder:text-[#8E96A0] resize-y focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30 leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="new-node-id" className={labelClass}>
                      {isEditing ? "Node ID (locked)" : "Node ID (optional)"}
                    </label>
                    <input
                      id="new-node-id"
                      type="text"
                      value={isEditing ? previewNodeId : customId}
                      readOnly={isEditing}
                      onChange={(e) => {
                        if (!isEditing) setCustomId(e.target.value);
                      }}
                      placeholder={previewNodeId}
                      className={`${inputClass} font-mono text-[11px] ${
                        isEditing ? "opacity-70 cursor-not-allowed" : ""
                      }`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="new-node-filepath" className={labelClass}>
                      Source module / file path
                    </label>
                    <input
                      id="new-node-filepath"
                      type="text"
                      value={filePath}
                      onChange={(e) => setFilePath(e.target.value)}
                      placeholder="components/TransferModal"
                      className={`${inputClass} font-mono text-[11px]`}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="new-node-trigger" className={labelClass}>
                    Trigger
                  </label>
                  <input
                    id="new-node-trigger"
                    type="text"
                    value={trigger}
                    onChange={(e) => setTrigger(e.target.value)}
                    placeholder='e.g. Row action "Send Wire" opens modal with sourceAccountId'
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-[100px_1fr] gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="new-node-method" className={labelClass}>
                      HTTP method
                    </label>
                    <select
                      id="new-node-method"
                      value={method}
                      onChange={(e) => setMethod(e.target.value)}
                      className={`${inputClass} font-mono`}
                    >
                      {HTTP_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="new-node-endpoint" className={labelClass}>
                      Endpoint URL / path
                    </label>
                    <input
                      id="new-node-endpoint"
                      type="text"
                      value={endpoint}
                      onChange={(e) => setEndpoint(e.target.value)}
                      placeholder="/api/v2/resource"
                      className={`${inputClass} font-mono text-[11px]`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="new-node-auth" className={labelClass}>
                      Auth / headers
                    </label>
                    <input
                      id="new-node-auth"
                      type="text"
                      value={auth}
                      onChange={(e) => setAuth(e.target.value)}
                      placeholder="Bearer JWT + Idempotency-Key"
                      className={`${inputClass} font-mono text-[11px]`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="new-node-recovery" className={labelClass}>
                      Recovery / action
                    </label>
                    <input
                      id="new-node-recovery"
                      type="text"
                      value={recovery}
                      onChange={(e) => setRecovery(e.target.value)}
                      placeholder="e.g. Offer 1-click retry with backoff"
                      className={inputClass}
                    />
                  </div>
                </div>
              </>
            )}

            {activeTab === "contracts" && (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="new-node-payload" className={labelClass}>
                      Request payload
                    </label>
                    <select
                      aria-label="Payload language"
                      value={payloadLanguage}
                      onChange={(e) => setPayloadLanguage(e.target.value)}
                      className="h-6 px-1.5 rounded border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] font-mono text-[10.5px] text-[#5B645E] dark:text-[#8E96A0]"
                    >
                      {CODE_LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    id="new-node-payload"
                    rows={4}
                    value={payload}
                    onChange={(e) => setPayload(e.target.value)}
                    placeholder={'{\n  "accountId": "acct_123"\n}'}
                    spellCheck={false}
                    className="w-full px-3 py-2 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] font-mono text-[11.5px] text-[#141917] dark:text-[#D6DCE5] placeholder:text-[#8E96A0] resize-y focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="new-node-response" className={labelClass}>
                      Expected response
                    </label>
                    <select
                      aria-label="Response language"
                      value={responseLanguage}
                      onChange={(e) => setResponseLanguage(e.target.value)}
                      className="h-6 px-1.5 rounded border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] font-mono text-[10.5px] text-[#5B645E] dark:text-[#8E96A0]"
                    >
                      {CODE_LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    id="new-node-response"
                    rows={4}
                    value={response}
                    onChange={(e) => setResponse(e.target.value)}
                    placeholder={'{\n  "status": "OK"\n}'}
                    spellCheck={false}
                    className="w-full px-3 py-2 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] font-mono text-[11.5px] text-[#141917] dark:text-[#D6DCE5] placeholder:text-[#8E96A0] resize-y focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="new-node-snippet" className={labelClass}>
                      Code snippet
                    </label>
                    <select
                      aria-label="Snippet language"
                      value={snippetLanguage}
                      onChange={(e) => setSnippetLanguage(e.target.value)}
                      className="h-6 px-1.5 rounded border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] font-mono text-[10.5px] text-[#5B645E] dark:text-[#8E96A0]"
                    >
                      {CODE_LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    id="new-node-snippet"
                    rows={4}
                    value={snippet}
                    onChange={(e) => setSnippet(e.target.value)}
                    placeholder="export async function runStep() { ... }"
                    spellCheck={false}
                    className="w-full px-3 py-2 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] font-mono text-[11.5px] text-[#141917] dark:text-[#D6DCE5] placeholder:text-[#8E96A0] resize-y focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                  />
                </div>
              </>
            )}

            {activeTab === "rules" && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="new-node-parsing" className={labelClass}>
                    Parsing & transformation rules (one per line)
                  </label>
                  <textarea
                    id="new-node-parsing"
                    rows={3}
                    value={parsingText}
                    onChange={(e) => setParsingText(e.target.value)}
                    placeholder={"amountCents -> formatUSD(amountCents / 100)\nstatus -> badgeLabel"}
                    className="w-full px-3 py-2 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] font-mono text-[11.5px] text-[#141917] dark:text-[#D6DCE5] placeholder:text-[#8E96A0] resize-y focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="new-node-displays" className={labelClass}>
                    UI display rules (one per line)
                  </label>
                  <textarea
                    id="new-node-displays"
                    rows={3}
                    value={displayText}
                    onChange={(e) => setDisplayText(e.target.value)}
                    placeholder={"Column: Available Balance (tabular-nums)\nShow empty state if no records"}
                    className="w-full px-3 py-2 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] text-xs text-[#141917] dark:text-[#EAECEF] placeholder:text-[#8E96A0] resize-y focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
                  />
                </div>

                <div className="space-y-2.5 pt-2 border-t border-[#EDEFEA] dark:border-[#21252B]">
                  <div className="flex items-center justify-between gap-2">
                    <span className={labelClass}>
                      Documented error cases ({errorCases.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddErrorCase}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#F6F7F5] dark:bg-[#21252B] text-[11px] font-medium text-[#141917] dark:text-[#EAECEF] hover:bg-[#EDEFEA] dark:hover:bg-[#2A2F37] transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      Add error case
                    </button>
                  </div>

                  {errorCases.length === 0 ? (
                    <p className="text-[11px] text-[#5B645E] dark:text-[#8E96A0]">
                      Add 4xx/5xx error cases to document failure states and optionally auto-link to an existing handler node.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {errorCases.map((errCase, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#14171A] space-y-2"
                        >
                          <div className="grid grid-cols-[72px_1fr_1fr_auto] gap-2 items-center">
                            <input
                              type="text"
                              aria-label={`Error ${idx + 1} status code`}
                              value={errCase.statusCode}
                              onChange={(e) =>
                                handleUpdateErrorCase(idx, {
                                  statusCode: e.target.value,
                                })
                              }
                              placeholder="422"
                              className="h-8 px-2 rounded border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] font-mono text-[11px] text-[#141917] dark:text-[#EAECEF]"
                            />
                            <input
                              type="text"
                              aria-label={`Error ${idx + 1} code`}
                              value={errCase.code}
                              onChange={(e) =>
                                handleUpdateErrorCase(idx, {
                                  code: e.target.value,
                                })
                              }
                              placeholder="INSUFFICIENT_FUNDS"
                              className="h-8 px-2 rounded border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] font-mono text-[11px] text-[#141917] dark:text-[#EAECEF]"
                            />
                            <select
                              aria-label={`Error ${idx + 1} target handler node`}
                              value={errCase.targetNodeId ?? ""}
                              onChange={(e) =>
                                handleUpdateErrorCase(idx, {
                                  targetNodeId: e.target.value,
                                })
                              }
                              className="h-8 px-2 rounded border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] font-mono text-[11px] text-[#141917] dark:text-[#EAECEF]"
                            >
                              <option value="">No target node</option>
                              {selectableTargetNodeIds.map((id) => (
                                <option key={id} value={id}>
                                  {id}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleRemoveErrorCase(idx)}
                              aria-label={`Remove error case ${idx + 1}`}
                              className="h-8 w-8 inline-flex items-center justify-center rounded text-[#5B645E] dark:text-[#8E96A0] hover:text-[#C2272D] dark:hover:text-[#F06469] hover:bg-[#FDF2F2] dark:hover:bg-[#2A1517] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              aria-label={`Error ${idx + 1} description`}
                              value={errCase.description}
                              onChange={(e) =>
                                handleUpdateErrorCase(idx, {
                                  description: e.target.value,
                                })
                              }
                              placeholder="Short explanation of the error"
                              className="h-8 px-2.5 rounded border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] text-[11px] text-[#141917] dark:text-[#EAECEF]"
                            />
                            <input
                              type="text"
                              aria-label={`Error ${idx + 1} recovery action`}
                              value={errCase.recoveryAction ?? ""}
                              onChange={(e) =>
                                handleUpdateErrorCase(idx, {
                                  recoveryAction: e.target.value,
                                })
                              }
                              placeholder="Recovery action (optional)"
                              className="h-8 px-2.5 rounded border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#111315] text-[11px] text-[#141917] dark:text-[#EAECEF]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 border-t border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#14171A] flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] font-mono text-[#5B645E] dark:text-[#8E96A0] truncate">
              id: {previewNodeId}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onCancel}
                className="h-8 px-3 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] text-xs font-medium text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 px-3.5 rounded-md bg-[#0F52BA] dark:bg-[#4C9AFF] text-white dark:text-[#111315] text-xs font-medium hover:opacity-90 transition-opacity"
              >
                {isEditing ? "Save changes" : "Add Node"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
