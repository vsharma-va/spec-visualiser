import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { AI_BLUEPRINT_PROMPT_TEMPLATE } from '../data/bankingPresets';

interface SchemaGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function SchemaGuideModal({ open, onClose }: SchemaGuideModalProps) {
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  if (!open) return null;

  const handleCopyPrompt = async () => {
    await navigator.clipboard.writeText(AI_BLUEPRINT_PROMPT_TEMPLATE);
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schema-guide-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-lg max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="schema-guide-title"
              className="text-base font-semibold text-slate-900"
            >
              AI Interview-to-Blueprint Markdown Specification
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Give this prompt template to your AI after the product discovery interview so it outputs a valid workflow graph file.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1">
              <div className="font-semibold text-slate-900">
                1. Define Nodes
              </div>
              <p className="text-slate-600 leading-relaxed">
                Use <code className="font-mono text-slate-900">## Node: id</code> with <code className="font-mono text-slate-900">type:</code> set to <code className="font-mono">ui</code>, <code className="font-mono">endpoint</code>, <code className="font-mono">parser</code>, <code className="font-mono">service</code>, <code className="font-mono">display</code>, or <code className="font-mono">error</code>.
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1">
              <div className="font-semibold text-slate-900">
                2. Document Contracts
              </div>
              <p className="text-slate-600 leading-relaxed">
                Nest <code className="font-mono text-slate-900">### Payload</code>, <code className="font-mono text-slate-900">### Response</code>, <code className="font-mono text-slate-900">### Parsing</code>, <code className="font-mono text-slate-900">### Displays</code>, and <code className="font-mono text-slate-900">### Errors</code> inside each node.
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1">
              <div className="font-semibold text-slate-900">
                3. Wire Flows & Errors
              </div>
              <p className="text-slate-600 leading-relaxed">
                Connect nodes under <code className="font-mono text-slate-900">## Flows</code> using <code className="font-mono">source -&gt; target : label [happy | success | error]</code>.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900">
                Ready-to-Copy AI Prompt Template
              </h3>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    Copied Prompt
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy AI Prompt
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-80">
              <code>{AI_BLUEPRINT_PROMPT_TEMPLATE}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
