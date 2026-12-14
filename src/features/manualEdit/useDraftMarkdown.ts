import { useCallback, useEffect, useState } from "react";
import { buildDraftDownloadFileName } from "./markdownMutator";

const STORAGE_KEY_DRAFT_MD = "ledgerflow_spec_draft_md_v1";
const STORAGE_KEY_DRAFT_META = "ledgerflow_spec_draft_meta_v1";

interface DraftMeta {
  baseFileName: string;
  updatedAt: string;
}

export type DraftEditorView = "draft" | "original";

function readStoredDraft(): { markdown: string | null; meta: DraftMeta | null } {
  try {
    const markdown = localStorage.getItem(STORAGE_KEY_DRAFT_MD);
    const rawMeta = localStorage.getItem(STORAGE_KEY_DRAFT_META);
    if (markdown === null) {
      return { markdown: null, meta: null };
    }
    const meta: DraftMeta | null = rawMeta ? JSON.parse(rawMeta) : null;
    return { markdown, meta };
  } catch {
    return { markdown: null, meta: null };
  }
}

interface UseDraftMarkdownOptions {
  originalMarkdown: string;
  originalFileName: string;
}

/**
 * Keeps manual graph edits in a separate localStorage draft copy so the user's
 * original markdown stays completely unchanged until they explicitly discard or save.
 */
export function useDraftMarkdown({
  originalMarkdown,
  originalFileName,
}: UseDraftMarkdownOptions) {
  const [draftMarkdown, setDraftMarkdown] = useState<string | null>(
    () => readStoredDraft().markdown,
  );
  const [draftMeta, setDraftMeta] = useState<DraftMeta | null>(
    () => readStoredDraft().meta,
  );
  const [editorSourceView, setEditorSourceView] =
    useState<DraftEditorView>("draft");

  const hasDraft = draftMarkdown !== null;
  const activeMarkdown = draftMarkdown ?? originalMarkdown;
  const draftFileName = buildDraftDownloadFileName(
    draftMeta?.baseFileName || originalFileName,
  );

  // Sync draft copy to dedicated localStorage keys whenever it changes
  useEffect(() => {
    try {
      if (draftMarkdown === null) {
        localStorage.removeItem(STORAGE_KEY_DRAFT_MD);
        localStorage.removeItem(STORAGE_KEY_DRAFT_META);
      } else {
        localStorage.setItem(STORAGE_KEY_DRAFT_MD, draftMarkdown);
        if (draftMeta) {
          localStorage.setItem(
            STORAGE_KEY_DRAFT_META,
            JSON.stringify(draftMeta),
          );
        }
      }
    } catch {
      // Ignore storage quota / private-mode failures cleanly
    }
  }, [draftMarkdown, draftMeta]);

  /**
   * Applies a mutation against the current working copy (forking the original
   * into the localStorage draft copy on the very first edit).
   */
  const applyDraftMutation = useCallback(
    (updater: (currentMarkdown: string) => string) => {
      setDraftMarkdown((prev) => {
        const base = prev ?? originalMarkdown;
        return updater(base);
      });
      setDraftMeta((prev) => ({
        baseFileName: prev?.baseFileName || originalFileName,
        updatedAt: new Date().toISOString(),
      }));
      setEditorSourceView("draft");
    },
    [originalMarkdown, originalFileName],
  );

  /**
   * Directly sets draft markdown (used when user edits the draft in the text editor).
   */
  const setWorkingDraft = useCallback(
    (nextMarkdown: string) => {
      setDraftMarkdown(nextMarkdown);
      setDraftMeta((prev) => ({
        baseFileName: prev?.baseFileName || originalFileName,
        updatedAt: new Date().toISOString(),
      }));
    },
    [originalFileName],
  );

  /**
   * Discards the localStorage draft copy and restores the untouched original.
   */
  const discardDraft = useCallback(() => {
    setDraftMarkdown(null);
    setDraftMeta(null);
    setEditorSourceView("draft");
  }, []);

  /**
   * Downloads the updated draft markdown directly to the user's computer.
   */
  const saveDraftToPc = useCallback(() => {
    const content = draftMarkdown ?? originalMarkdown;
    const fileName = buildDraftDownloadFileName(
      draftMeta?.baseFileName || originalFileName,
    );
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, [draftMarkdown, draftMeta, originalFileName, originalMarkdown]);

  return {
    hasDraft,
    draftMarkdown,
    draftMeta,
    draftFileName,
    activeMarkdown,
    editorSourceView,
    setEditorSourceView,
    applyDraftMutation,
    setWorkingDraft,
    discardDraft,
    saveDraftToPc,
  };
}
