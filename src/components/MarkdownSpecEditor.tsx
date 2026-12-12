import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  X,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import {
  oneDark,
  oneLight,
} from 'react-syntax-highlighter/dist/esm/styles/prism';
import { ParseDiagnostic } from '../types/workflow';

type EditorViewMode = 'source' | 'preview';

const STORAGE_KEY_MD_VIEW = 'ledgerflow_md_view_v1';

interface MarkdownSpecEditorProps {
  fileName: string;
  value: string;
  onChange: (next: string) => void;
  diagnostics: ParseDiagnostic[];
  nodeCount: number;
  edgeCount: number;
  onExportJson: () => void;
  onClose?: () => void;
}

function splitFrontmatter(raw: string): {
  frontmatter: Array<{ key: string; value: string }>;
  body: string;
} {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { frontmatter: [], body: normalized };
  }
  const endIdx = normalized.indexOf('\n---', 4);
  if (endIdx === -1) {
    return { frontmatter: [], body: normalized };
  }
  const fmBlock = normalized.slice(4, endIdx);
  const restStart = normalized.indexOf('\n', endIdx + 4);
  const body = restStart === -1 ? '' : normalized.slice(restStart + 1);
  const frontmatter: Array<{ key: string; value: string }> = [];
  for (const line of fmBlock.split('\n')) {
    const match = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
    if (match) {
      frontmatter.push({
        key: match[1].trim(),
        value: match[2].trim().replace(/^["']|["']$/g, ''),
      });
    }
  }
  return { frontmatter, body };
}

export function MarkdownSpecEditor({
  fileName,
  value,
  onChange,
  diagnostics,
  nodeCount,
  edgeCount,
  onExportJson,
  onClose,
}: MarkdownSpecEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(true);
  const [viewMode, setViewMode] = useState<EditorViewMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_MD_VIEW);
    return saved === 'preview' ? 'preview' : 'source';
  });
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_MD_VIEW, viewMode);
  }, [viewMode]);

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

  const lineCount = useMemo(() => value.split('\n').length, [value]);
  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;

  const { frontmatter, body } = useMemo(() => splitFrontmatter(value), [value]);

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
    setViewMode('source');
    window.setTimeout(() => {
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
    }, 20);
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#181B1F]">
      {/* Editor Header */}
      <div className="px-4 py-2.5 border-b border-[#D9DDD6] dark:border-[#2D323B] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-[#141917] dark:text-[#EAECEF] truncate">
            {fileName}
          </div>
          <div className="text-[11px] text-[#5B645E] dark:text-[#8E96A0] tabular-nums mt-0.5 truncate">
            {nodeCount} nodes, {edgeCount} flows, {lineCount} lines
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Source / Compiled Preview Toggle */}
          <div
            className="h-7 flex items-center gap-0.5 p-0.5 bg-[#EDEFEA] dark:bg-[#21252B] rounded-md border border-[#D9DDD6] dark:border-[#2D323B]"
            role="group"
            aria-label="Markdown view format"
          >
            <button
              type="button"
              onClick={() => setViewMode('source')}
              aria-pressed={viewMode === 'source'}
              className={`h-full inline-flex items-center gap-1 px-2 text-[11px] font-medium rounded-sm transition-colors whitespace-nowrap ${
                viewMode === 'source'
                  ? 'bg-white dark:bg-[#181B1F] text-[#141917] dark:text-[#EAECEF]'
                  : 'text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF]'
              }`}
              title="Edit raw markdown"
            >
              <Code2 className="w-3 h-3" />
              Text
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              aria-pressed={viewMode === 'preview'}
              className={`h-full inline-flex items-center gap-1 px-2 text-[11px] font-medium rounded-sm transition-colors whitespace-nowrap ${
                viewMode === 'preview'
                  ? 'bg-white dark:bg-[#181B1F] text-[#141917] dark:text-[#EAECEF]'
                  : 'text-[#5B645E] dark:text-[#8E96A0] hover:text-[#141917] dark:hover:text-[#EAECEF]'
              }`}
              title="View compiled markdown"
            >
              <Eye className="w-3 h-3" />
              Compiled
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="h-7 inline-flex items-center gap-1 px-2 text-[11px] font-medium text-[#141917] dark:text-[#EAECEF] bg-[#F6F7F5] dark:bg-[#21252B] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md hover:bg-[#EDEFEA] dark:hover:bg-[#2A2F37] transition-colors whitespace-nowrap"
            title="Copy Markdown source"
            aria-label="Copy Markdown source"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#157347] dark:text-[#48B884]" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#5B645E] dark:text-[#8E96A0]" />
            )}
          </button>
          <button
            type="button"
            onClick={handleDownloadMd}
            className="h-7 inline-flex items-center gap-1 px-2 text-[11px] font-medium text-[#141917] dark:text-[#EAECEF] bg-[#F6F7F5] dark:bg-[#21252B] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md hover:bg-[#EDEFEA] dark:hover:bg-[#2A2F37] transition-colors whitespace-nowrap"
            title="Download Markdown file"
          >
            <Download className="w-3 h-3 text-[#5B645E] dark:text-[#8E96A0]" />
            .md
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="h-7 inline-flex items-center px-2 text-[11px] font-medium text-[#141917] dark:text-[#EAECEF] bg-[#F6F7F5] dark:bg-[#21252B] border border-[#D9DDD6] dark:border-[#2D323B] rounded-md hover:bg-[#EDEFEA] dark:hover:bg-[#2A2F37] transition-colors whitespace-nowrap"
            title="Export parsed JSON"
          >
            JSON
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#5B645E] dark:text-[#8E96A0] hover:bg-[#EDEFEA] dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF] transition-colors"
              aria-label="Close markdown panel"
              title="Close markdown panel"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Editor Body: Raw Text or Compiled Markdown */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        {viewMode === 'source' ? (
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            aria-label="Feature workflow markdown specification"
            className="w-full h-full resize-none p-5 font-mono text-[12px] leading-[1.7] text-[#141917] dark:text-[#D6DCE5] bg-[#FAFBF9] dark:bg-[#14171A] focus:outline-none selection:bg-[#0F52BA]/15 dark:selection:bg-[#5CA3FF]/25 placeholder:text-[#8E96A0]"
            placeholder="## Node: accounts_table&#10;type: ui&#10;title: Accounts Table&#10;..."
          />
        ) : (
          <div className="w-full h-full overflow-y-auto p-5 bg-[#FAFBF9] dark:bg-[#14171A] text-[#141917] dark:text-[#D6DCE5]">
            {frontmatter.length > 0 && (
              <dl className="mb-5 pb-4 border-b border-[#D9DDD6] dark:border-[#2D323B] grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
                {frontmatter.map((entry) => (
                  <div key={entry.key} className="contents">
                    <dt className="font-mono text-[#5B645E] dark:text-[#8E96A0]">
                      {entry.key}
                    </dt>
                    <dd className="text-[#141917] dark:text-[#EAECEF] font-medium break-words">
                      {entry.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="text-[13px] leading-relaxed space-y-3">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  h1: ({ children }) => (
                    <h1 className="text-xl font-semibold text-[#141917] dark:text-[#EAECEF] mt-5 first:mt-0 mb-2 font-display">
                      {children}
                    </h1>
                  ),
                  h2: ({ children }) => (
                    <h2 className="text-base font-semibold text-[#141917] dark:text-[#EAECEF] mt-6 mb-2 pt-4 border-t border-[#EDEFEA] dark:border-[#21252B] font-display">
                      {children}
                    </h2>
                  ),
                  h3: ({ children }) => (
                    <h3 className="text-sm font-semibold text-[#0F52BA] dark:text-[#5CA3FF] mt-4 mb-1.5 font-display">
                      {children}
                    </h3>
                  ),
                  p: ({ children }) => (
                    <p className="text-[#141917] dark:text-[#D6DCE5] leading-relaxed my-2 whitespace-pre-wrap">
                      {children}
                    </p>
                  ),
                  ul: ({ children }) => (
                    <ul className="list-disc pl-5 my-2 space-y-1 text-[#141917] dark:text-[#D6DCE5]">
                      {children}
                    </ul>
                  ),
                  ol: ({ children }) => (
                    <ol className="list-decimal pl-5 my-2 space-y-1 text-[#141917] dark:text-[#D6DCE5]">
                      {children}
                    </ol>
                  ),
                  li: ({ children }) => (
                    <li className="leading-relaxed">{children}</li>
                  ),
                  blockquote: ({ children }) => (
                    <blockquote className="pl-3.5 my-3 border-l border-[#D9DDD6] dark:border-[#2D323B] text-[#5B645E] dark:text-[#8E96A0] italic">
                      {children}
                    </blockquote>
                  ),
                  hr: () => (
                    <hr className="my-5 border-[#D9DDD6] dark:border-[#2D323B]" />
                  ),
                  a: ({ href, children }) => (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#0F52BA] dark:text-[#5CA3FF] underline underline-offset-2"
                    >
                      {children}
                    </a>
                  ),
                  table: ({ children }) => (
                    <div className="my-3 overflow-x-auto border border-[#D9DDD6] dark:border-[#2D323B] rounded-md">
                      <table className="w-full text-xs text-left border-collapse">
                        {children}
                      </table>
                    </div>
                  ),
                  thead: ({ children }) => (
                    <thead className="bg-[#EDEFEA] dark:bg-[#21252B] text-[#141917] dark:text-[#EAECEF]">
                      {children}
                    </thead>
                  ),
                  th: ({ children }) => (
                    <th className="px-3 py-2 font-semibold border-b border-[#D9DDD6] dark:border-[#2D323B]">
                      {children}
                    </th>
                  ),
                  td: ({ children }) => (
                    <td className="px-3 py-2 border-b border-[#EDEFEA] dark:border-[#21252B]">
                      {children}
                    </td>
                  ),
                  code: ({ className, children }) => {
                    const match = /language-(\w+)/.exec(className || '');
                    const rawCode = String(children).replace(/\n$/, '');
                    if (!match && !rawCode.includes('\n')) {
                      return (
                        <code className="px-1.5 py-0.5 rounded bg-[#EDEFEA] dark:bg-[#21252B] text-[#141917] dark:text-[#EAECEF] font-mono text-[11px]">
                          {children}
                        </code>
                      );
                    }
                    const lines = rawCode.split('\n');
                    return (
                      <div className="my-2.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] overflow-hidden">
                        <SyntaxHighlighter
                          language={match?.[1] || 'text'}
                          style={isDark ? oneDark : oneLight}
                          showLineNumbers={true}
                          wrapLines={true}
                          customStyle={{
                            margin: 0,
                            padding: '0.75rem',
                            fontSize: '11px',
                            lineHeight: '1.6',
                            fontFamily: 'JetBrains Mono, monospace',
                            background: isDark ? '#111315' : '#FFFFFF',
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
                          {rawCode}
                        </SyntaxHighlighter>
                      </div>
                    );
                  },
                  pre: ({ children }) => <>{children}</>,
                }}
              >
                {body}
              </ReactMarkdown>
            </div>
          </div>
        )}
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
