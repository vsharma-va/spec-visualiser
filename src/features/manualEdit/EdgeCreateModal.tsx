import { useEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { EdgeKind, WorkflowNodeSpec } from "../../types/workflow";
import { EDGE_KIND_OPTIONS } from "./nodeTypeConfig";

interface EdgeCreateModalProps {
  open: boolean;
  sourceNode: WorkflowNodeSpec | null;
  targetNode: WorkflowNodeSpec | null;
  onSubmit: (payload: {
    source: string;
    target: string;
    label: string;
    kind: EdgeKind;
  }) => void;
  onCancel: () => void;
}

function getDefaultEdgeKind(targetNode: WorkflowNodeSpec | null): EdgeKind {
  if (!targetNode) return "happy";
  if (targetNode.type === "error") return "error";
  if (targetNode.type === "display") return "success";
  return "happy";
}

function getDefaultEdgeLabel(kind: EdgeKind): string {
  if (kind === "error") return "On error";
  if (kind === "success") return "Returns 200 OK";
  if (kind === "async") return "Queues async job";
  return "Next step";
}

export function EdgeCreateModal({
  open,
  sourceNode,
  targetNode,
  onSubmit,
  onCancel,
}: EdgeCreateModalProps) {
  const [kind, setKind] = useState<EdgeKind>("happy");
  const [label, setLabel] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const defaultKind = getDefaultEdgeKind(targetNode);
    setKind(defaultKind);
    setLabel(getDefaultEdgeLabel(defaultKind));
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [open, sourceNode, targetNode]);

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

  if (!open || !sourceNode || !targetNode) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      source: sourceNode.id,
      target: targetNode.id,
      label: label.trim() || getDefaultEdgeLabel(kind),
      kind,
    });
  };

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
        aria-labelledby="create-edge-dialog-title"
        className="w-full max-w-md rounded-lg border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] shadow-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#D9DDD6] dark:border-[#2D323B] flex items-center justify-between gap-3">
          <div>
            <h2
              id="create-edge-dialog-title"
              className="text-sm font-semibold text-[#141917] dark:text-[#EAECEF] font-display"
            >
              Connect Workflow Steps
            </h2>
            <p className="text-[11px] text-[#5B645E] dark:text-[#8E96A0] mt-0.5">
              Adds this edge under <code className="font-mono">## Flows</code> in your draft copy
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel creating edge"
            className="p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Source -> Target preview */}
          <div className="flex items-center gap-2 p-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] text-xs">
            <span className="font-medium text-[#141917] dark:text-[#EAECEF] truncate flex-1">
              {sourceNode.title}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#5B645E] dark:text-[#8E96A0] shrink-0" />
            <span className="font-medium text-[#141917] dark:text-[#EAECEF] truncate flex-1 text-right">
              {targetNode.title}
            </span>
          </div>

          {/* Edge Label */}
          <div className="space-y-1.5">
            <label
              htmlFor="new-edge-label"
              className="block text-xs font-medium text-[#141917] dark:text-[#EAECEF]"
            >
              Edge label
            </label>
            <input
              ref={inputRef}
              id="new-edge-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Submits request, 422 Insufficient funds"
              className="w-full h-9 px-3 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-[#FAFBF9] dark:bg-[#111315] text-xs text-[#141917] dark:text-[#EAECEF] placeholder:text-[#8E96A0] focus:outline-none focus:ring-2 focus:ring-[#0F52BA]/25 dark:focus:ring-[#5CA3FF]/30"
            />
          </div>

          {/* Flow Kind Selector */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#141917] dark:text-[#EAECEF]">
              Flow type
            </span>
            <div className="grid grid-cols-2 gap-2">
              {EDGE_KIND_OPTIONS.map((opt) => {
                const selected = kind === opt.kind;
                return (
                  <button
                    key={opt.kind}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setKind(opt.kind)}
                    className={`text-left px-3 py-2 rounded-md border transition-colors cursor-pointer ${
                      selected
                        ? "border-[#0F52BA] dark:border-[#5CA3FF] bg-[#EBF2FC]/60 dark:bg-[#17243A]"
                        : "border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] hover:bg-[#F6F7F5] dark:hover:bg-[#21252B]"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClass}`}
                      />
                      <span className="text-xs font-semibold text-[#141917] dark:text-[#EAECEF]">
                        {opt.label}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-[#5B645E] dark:text-[#8E96A0] mt-0.5 leading-snug">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EDEFEA] dark:border-[#21252B]">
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
              Create Edge
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
