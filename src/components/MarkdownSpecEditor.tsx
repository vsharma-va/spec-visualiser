import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileCode2,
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
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Editor Header */}
      <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 truncate font-mono">
            <FileCode2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="truncate">{fileName}</span>
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 flex items-center gap-1.5">
            <span>{lineCount} lines</span>
            <span aria-hidden="true">·</span>
            <span>{nodeCount} nodes</span>
            <span aria-hidden="true">·</span>
            <span>{edgeCount} flows</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            title="Copy Markdown source"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                Copy
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownloadMd}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            title="Download .md file"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            .md
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            title="Export structured JSON for coding agents"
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
          className="w-full h-full resize-none p-4 font-mono text-[12px] leading-[1.65] text-slate-800 bg-white focus:outline-none selection:bg-blue-100"
          placeholder="## Node: accounts_table&#10;type: ui&#10;title: Accounts Table&#10;..."
        />
      </div>

      {/* Parse Validation & Diagnostics Footer */}
      {diagnostics.length > 0 && (
        <div className="border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => setShowDiagnostics((v) => !v)}
            className="w-full px-4 py-2 flex items-center justify-between text-xs font-medium text-slate-800 hover:bg-slate-100/70 transition-colors"
          >
            <span className="flex items-center gap-2">
              {errorCount > 0 ? (
                <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              )}
              <span>
                Validation{' '}
                <span className="text-slate-500 font-normal tabular-nums">
                  ({errorCount} {errorCount === 1 ? 'error' : 'errors'} ·{' '}
                  {warningCount} {warningCount === 1 ? 'warning' : 'warnings'})
                </span>
              </span>
            </span>
            <span className="text-[11px] text-slate-500">
              {showDiagnostics ? 'Hide' : 'Show'}
            </span>
          </button>

          {showDiagnostics && (
            <div className="max-h-36 overflow-y-auto border-t border-slate-200 divide-y divide-slate-100 bg-white">
              {diagnostics.map((d, idx) => (
                <button
                  key={`${d.lineNumber}-${idx}`}
                  type="button"
                  onClick={() => jumpToLine(d.lineNumber)}
                  className="w-full text-left px-4 py-2 flex items-start gap-2.5 text-xs hover:bg-slate-50 transition-colors"
                >
                  <span
                    className={`font-mono tabular-nums text-[11px] shrink-0 mt-0.5 ${
                      d.severity === 'error' ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    L{d.lineNumber}
                  </span>
                  <span className="text-slate-700 leading-snug">{d.message}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
