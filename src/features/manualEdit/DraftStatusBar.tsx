import { Download, GitCompareArrows, RotateCcw } from "lucide-react";
import { DraftEditorView } from "./useDraftMarkdown";

interface DraftStatusBarProps {
  draftFileName: string;
  editorSourceView: DraftEditorView;
  highlightChanges: boolean;
  addedLines: number;
  removedLines: number;
  onToggleHighlightChanges: () => void;
  onChangeView: (view: DraftEditorView) => void;
  onSaveToPc: () => void;
  onDiscardDraft: () => void;
}

export function DraftStatusBar({
  draftFileName,
  editorSourceView,
  highlightChanges,
  addedLines,
  removedLines,
  onToggleHighlightChanges,
  onChangeView,
  onSaveToPc,
  onDiscardDraft,
}: DraftStatusBarProps) {
  return (
    <div
      data-testid="draft-status-bar"
      className="shrink-0 bg-[#EBF2FC] dark:bg-[#17243A] border-b border-[#C6DAFA] dark:border-[#274066] px-5 py-1.5 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-2 h-2 rounded-full bg-[#0F52BA] dark:bg-[#5CA3FF] shrink-0" />
        <span className="font-semibold text-[#0F52BA] dark:text-[#8BBFFF] whitespace-nowrap">
          Draft copy active
        </span>
        {(addedLines > 0 || removedLines > 0) && (
          <span
            className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded bg-white/75 dark:bg-[#111315]/55 border border-[#C6DAFA] dark:border-[#274066] whitespace-nowrap shrink-0"
            aria-label={`${addedLines} lines added, ${removedLines} lines removed`}
          >
            <span className="text-[#157347] dark:text-[#48B884] font-medium">
              +{addedLines}
            </span>
            <span className="text-[#C2272D] dark:text-[#F06469] font-medium">
              −{removedLines}
            </span>
          </span>
        )}
        <span className="text-[#4B6184] dark:text-[#98B4DB] truncate hidden xl:inline">
          Original markdown remains unchanged
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        <button
          type="button"
          aria-pressed={highlightChanges}
          onClick={onToggleHighlightChanges}
          className={`h-7 inline-flex items-center gap-1.5 px-2.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
            highlightChanges
              ? "bg-[#157347] dark:bg-[#2F9E68] border-[#157347] dark:border-[#2F9E68] text-white"
              : "bg-white/80 dark:bg-[#181B1F] border-[#C6DAFA] dark:border-[#274066] text-[#3B4E6B] dark:text-[#A9C2E6] hover:bg-white dark:hover:bg-[#21252B] hover:text-[#141917] dark:hover:text-[#EAECEF]"
          }`}
          title="Highlight additions and changes relative to the original markdown"
        >
          <GitCompareArrows className="w-3 h-3" />
          Highlight changes
        </button>

        <div
          className="h-7 flex items-center gap-0.5 p-0.5 bg-white/80 dark:bg-[#111315]/60 rounded-md border border-[#C6DAFA] dark:border-[#274066]"
          role="group"
          aria-label="Compare draft and original markdown"
        >
          <button
            type="button"
            aria-pressed={editorSourceView === "draft"}
            onClick={() => onChangeView("draft")}
            className={`h-full px-2 text-[11px] font-medium rounded-sm transition-colors whitespace-nowrap ${
              editorSourceView === "draft"
                ? "bg-[#0F52BA] dark:bg-[#4C9AFF] text-white dark:text-[#111315]"
                : "text-[#3B4E6B] dark:text-[#A9C2E6] hover:text-[#141917] dark:hover:text-[#EAECEF]"
            }`}
          >
            Draft
          </button>
          <button
            type="button"
            aria-pressed={editorSourceView === "original"}
            onClick={() => onChangeView("original")}
            className={`h-full px-2 text-[11px] font-medium rounded-sm transition-colors whitespace-nowrap ${
              editorSourceView === "original"
                ? "bg-[#0F52BA] dark:bg-[#4C9AFF] text-white dark:text-[#111315]"
                : "text-[#3B4E6B] dark:text-[#A9C2E6] hover:text-[#141917] dark:hover:text-[#EAECEF]"
            }`}
          >
            Original
          </button>
        </div>

        <button
          type="button"
          onClick={onSaveToPc}
          title={`Download ${draftFileName}`}
          className="h-7 inline-flex items-center gap-1.5 px-2.5 text-[11px] font-medium text-white dark:text-[#111315] bg-[#0F52BA] dark:bg-[#4C9AFF] rounded-md hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          <Download className="w-3 h-3" />
          Save updated .md
        </button>

        <button
          type="button"
          onClick={onDiscardDraft}
          className="h-7 inline-flex items-center gap-1 px-2 text-[11px] font-medium text-[#3B4E6B] dark:text-[#A9C2E6] border border-[#C6DAFA] dark:border-[#274066] bg-white/80 dark:bg-[#181B1F] rounded-md hover:bg-white dark:hover:bg-[#21252B] hover:text-[#C2272D] dark:hover:text-[#F06469] transition-colors whitespace-nowrap"
          title="Discard draft copy and revert to original markdown"
        >
          <RotateCcw className="w-3 h-3" />
          Discard
        </button>
      </div>
    </div>
  );
}
