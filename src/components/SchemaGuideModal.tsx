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
      className="fixed inset-0 z-50 bg-[#141917]/40 dark:bg-black/65 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schema-guide-title"
    >
      <div className="bg-white dark:bg-[#181B1F] border border-[#D9DDD6] dark:border-[#2D323B] rounded-lg shadow-lg max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#D9DDD6] dark:border-[#2D323B] flex items-center justify-between gap-4">
          <div>
            <h2
              id="schema-guide-title"
              className="text-base font-semibold text-[#141917] dark:text-[#EAECEF]"
            >
              Markdown Blueprint Prompt Guide
            </h2>
            <p className="text-xs text-[#5B645E] dark:text-[#8E96A0] mt-0.5">
              Give this prompt template to your AI after product discovery so it generates a valid workflow specification.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
            aria-label="Close guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-[#141917] dark:text-[#EAECEF]">
                Frontmatter & nodes
              </div>
              <p className="text-[#5B645E] dark:text-[#8E96A0] leading-relaxed">
                Set <code className="font-mono text-[#141917] dark:text-[#EAECEF]">jira:</code> and <code className="font-mono text-[#141917] dark:text-[#EAECEF]">title:</code> at the top, then define each step with <code className="font-mono text-[#141917] dark:text-[#EAECEF]">## Node: id</code>, <code className="font-mono text-[#141917] dark:text-[#EAECEF]">type:</code>, and optional <code className="font-mono text-[#141917] dark:text-[#EAECEF]">filePath:</code>.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-[#141917] dark:text-[#EAECEF]">
                Contracts & rules
              </div>
              <p className="text-[#5B645E] dark:text-[#8E96A0] leading-relaxed">
                Document details under <code className="font-mono text-[#141917] dark:text-[#EAECEF]">### Payload</code>, <code className="font-mono text-[#141917] dark:text-[#EAECEF]">### Response</code>, <code className="font-mono text-[#141917] dark:text-[#EAECEF]">### Parsing</code>, <code className="font-mono text-[#141917] dark:text-[#EAECEF]">### Displays</code>, <code className="font-mono text-[#141917] dark:text-[#EAECEF]">### Errors</code>, and <code className="font-mono text-[#141917] dark:text-[#EAECEF]">### Recovery</code>.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-[#141917] dark:text-[#EAECEF]">
                Connections
              </div>
              <p className="text-[#5B645E] dark:text-[#8E96A0] leading-relaxed">
                Wire transitions under <code className="font-mono text-[#141917] dark:text-[#EAECEF]">## Flows</code> with <code className="font-mono text-[#141917] dark:text-[#EAECEF]">source -&gt; target : label [happy | success | error | async]</code>.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-[#EDEFEA] dark:border-[#21252B]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#141917] dark:text-[#EAECEF]">
                Prompt template
              </h3>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0F52BA] dark:bg-[#4C9AFF] text-white dark:text-[#111315] text-xs font-medium hover:opacity-90 transition-opacity"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy prompt
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 rounded-md bg-[#F6F7F5] dark:bg-[#111315] border border-[#D9DDD6] dark:border-[#2D323B] text-[#141917] dark:text-[#D6DCE5] font-mono text-[11px] leading-relaxed overflow-x-auto max-h-80">
              <code>{AI_BLUEPRINT_PROMPT_TEMPLATE}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
