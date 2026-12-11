import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Download,
} from 'lucide-react';
import { ParseDiagnostic } from '../types/workflow';

interface MarkdownSpecEditorProps {
  fileName: string;
  value: string;
  onChange: (next: string) => void;
  diagnostics: ParseDiagnostic[];
  nodeCount: number;
  edgeCount: number;
  onExportJson: () => void;
}

export function MarkdownSpecEditor({
  fileName,
  value,
  onChange,
  diagnostics,
  nodeCount,
  edgeCount,
  onExportJson,
}: MarkdownSpecEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(true);

  const lineCount = useMemo(() => value.split('\n').length, [value]);
  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadMd = () => {
    const blob = new Blob([value], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName.endsWith('.md') ? fileName : `${fileName}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const jumpToLine = (lineNumber: number) => {
    const el = textareaRef.current;
    if (!el) return;
    const lines = value.split('\n');
    let offset = 0;
    for (let i = 0; i < Math.min(lineNumber - 1, lines.length); i++) {
      offset += lines[i].length + 1;
    }
    el.focus();
    el.setSelectionRange(offset, offset + (lines[lineNumber - 1]?.length ?? 0));
    const approxScroll = Math.max(0, (lineNumber - 6) * 20);
    el.scrollTop = approxScroll;
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#181B1F] border-r border-[#D9DDD6] dark:border-[#2D323B]">
      {/* Editor Header */}
      <div className="px-4 py-3 border-b border-[#D9DDD6] dark:border-[#2D323B] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#141917] dark:text-[#EAECEF] truncate">
            {fileName}
          </div>
          <div className="text-[11px] text-[#5B645E] dark:text-[#8E96A0] tabular-nums mt-0.5">
            {nodeCount} nodes, {edgeCount} flows, {lineCount} lines
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#141917] dark:text-[#EAECEF] bg-[#F6F7F5] dark:bg-[#21252B] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md hover:bg-[#EDEFEA] dark:hover:bg-[#2A2F37] transition-colors whitespace-nowrap"
            title="Copy Markdown source"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#157347] dark:text-[#48B884]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#5B645E] dark:text-[#8E96A0]" />
                Copy
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownloadMd}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#141917] dark:text-[#EAECEF] bg-[#F6F7F5] dark:bg-[#21252B] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md hover:bg-[#EDEFEA] dark:hover:bg-[#2A2F37] transition-colors whitespace-nowrap"
            title="Download Markdown file"
          >
            <Download className="w-3.5 h-3.5 text-[#5B645E] dark:text-[#8E96A0]" />
            .md
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#141917] dark:text-[#EAECEF] bg-[#F6F7F5] dark:bg-[#21252B] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md hover:bg-[#EDEFEA] dark:hover:bg-[#2A2F37] transition-colors whitespace-nowrap"
            title="Export parsed JSON"
          >
            JSON
          </button>
        </div>
      </div>

      {/* Markdown Source Textarea */}
      <div className="flex-1 min-h-0 relative">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          aria-label="Feature workflow markdown specification"
          className="w-full h-full resize-none p-5 font-mono text-[12px] leading-[1.7] text-[#141917] dark:text-[#D6DCE5] bg-[#FAFBF9] dark:bg-[#14171A] focus:outline-none selection:bg-[#0F52BA]/15 dark:selection:bg-[#5CA3FF]/25 placeholder:text-[#8E96A0]"
          placeholder="## Node: accounts_table&#10;type: ui&#10;title: Accounts Table&#10;..."
        />
      </div>

      {/* Parse Validation & Diagnostics Footer */}
      {diagnostics.length > 0 && (
        <div className="border-t border-[#D9DDD6] dark:border-[#2D323B] bg-[#F6F7F5] dark:bg-[#181B1F]">
          <button
            type="button"
            onClick={() => setShowDiagnostics((v) => !v)}
            className="w-full px-4 py-2 flex items-center justify-between text-xs font-medium text-[#141917] dark:text-[#EAECEF] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] transition-colors"
          >
            <span className="flex items-center gap-2">
              {errorCount > 0 ? (
                <AlertCircle className="w-3.5 h-3.5 text-[#C2272D] dark:text-[#F06469] shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-[#A86400] dark:text-[#E2A23B] shrink-0" />
              )}
              <span>
                Validation{' '}
                <span className="text-[#5B645E] dark:text-[#8E96A0] font-normal tabular-nums">
                  ({errorCount} {errorCount === 1 ? 'error' : 'errors'},{' '}
                  {warningCount} {warningCount === 1 ? 'warning' : 'warnings'})
                </span>
              </span>
            </span>
            <span className="text-[11px] text-[#5B645E] dark:text-[#8E96A0]">
              {showDiagnostics ? 'Hide' : 'Show'}
            </span>
          </button>

          {showDiagnostics && (
            <div className="max-h-36 overflow-y-auto border-t border-[#D9DDD6] dark:border-[#2D323B] divide-y divide-[#EDEFEA] dark:divide-[#21252B] bg-white dark:bg-[#14171A]">
              {diagnostics.map((d, idx) => (
                <button
                  key={`${d.lineNumber}-${idx}`}
                  type="button"
                  onClick={() => jumpToLine(d.lineNumber)}
                  className="w-full text-left px-4 py-2 flex items-start gap-2.5 text-xs hover:bg-[#F6F7F5] dark:hover:bg-[#181B1F] transition-colors"
                >
                  <span
                    className={`font-mono tabular-nums text-[11px] shrink-0 mt-0.5 ${
                      d.severity === 'error'
                        ? 'text-[#C2272D] dark:text-[#F06469]'
                        : 'text-[#A86400] dark:text-[#E2A23B]'
                    }`}
                  >
                    Line {d.lineNumber}
                  </span>
                  <span className="text-[#141917] dark:text-[#D6DCE5] leading-snug">
                    {d.message}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
