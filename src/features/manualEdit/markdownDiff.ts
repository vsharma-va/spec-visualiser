import { EdgeKind, ParsedWorkflow, WorkflowNodeSpec } from "../../types/workflow";

export type DiffLineType = "unchanged" | "added" | "removed";

export interface DiffLine {
  type: DiffLineType;
  content: string;
  originalLineNumber: number | null;
  currentLineNumber: number | null;
}

export interface DiffSummary {
  addedLines: number;
  removedLines: number;
  hasChanges: boolean;
}

export interface RemovedEdgeSummary {
  source: string;
  target: string;
  label: string;
  kind: EdgeKind;
}

export interface WorkflowDiff {
  addedNodeIds: Set<string>;
  modifiedNodeIds: Set<string>;
  removedNodeIds: Set<string>;
  removedNodes: Array<{ id: string; title: string; type: WorkflowNodeSpec["type"] }>;
  addedEdgeKeys: Set<string>;
  modifiedEdgeKeys: Set<string>;
  removedEdges: RemovedEdgeSummary[];
  changedNodeFields: Map<string, Set<string>>;
  hasChanges: boolean;
}

/**
 * Generates a stable multiset key for comparing edges across original and draft workflows
 * without depending on parser-assigned edge array indices.
 */
export function buildEdgeDiffKey(source: string, target: string): string {
  return `${source}->${target}`;
}

/**
 * Computes a clean, deterministic line-by-line diff between original and current markdown.
 * Uses prefix/suffix trimming plus standard LCS DP, falling back gracefully on huge files.
 */
export function computeLineDiff(original: string, current: string): DiffLine[] {
  const normOrig = original.replace(/\r\n/g, "\n");
  const normCurr = current.replace(/\r\n/g, "\n");

  if (normOrig === normCurr) {
    if (!normCurr) return [];
    return normCurr.split("\n").map((content, idx) => ({
      type: "unchanged" as const,
      content,
      originalLineNumber: idx + 1,
      currentLineNumber: idx + 1,
    }));
  }

  const origLines = normOrig === "" ? [] : normOrig.split("\n");
  const currLines = normCurr === "" ? [] : normCurr.split("\n");

  let prefix = 0;
  const minLen = Math.min(origLines.length, currLines.length);
  while (prefix < minLen && origLines[prefix] === currLines[prefix]) {
    prefix += 1;
  }

  let origEnd = origLines.length;
  let currEnd = currLines.length;
  while (
    origEnd > prefix &&
    currEnd > prefix &&
    origLines[origEnd - 1] === currLines[currEnd - 1]
  ) {
    origEnd -= 1;
    currEnd -= 1;
  }

  const result: DiffLine[] = [];

  for (let i = 0; i < prefix; i += 1) {
    result.push({
      type: "unchanged",
      content: origLines[i],
      originalLineNumber: i + 1,
      currentLineNumber: i + 1,
    });
  }

  const midOrig = origLines.slice(prefix, origEnd);
  const midCurr = currLines.slice(prefix, currEnd);
  const m = midOrig.length;
  const n = midCurr.length;

  // Guard DP table size for very large pasted specs
  if (m * n > 250_000) {
    for (let i = 0; i < m; i += 1) {
      result.push({
        type: "removed",
        content: midOrig[i],
        originalLineNumber: prefix + i + 1,
        currentLineNumber: null,
      });
    }
    for (let j = 0; j < n; j += 1) {
      result.push({
        type: "added",
        content: midCurr[j],
        originalLineNumber: null,
        currentLineNumber: prefix + j + 1,
      });
    }
  } else if (m === 0) {
    for (let j = 0; j < n; j += 1) {
      result.push({
        type: "added",
        content: midCurr[j],
        originalLineNumber: null,
        currentLineNumber: prefix + j + 1,
      });
    }
  } else if (n === 0) {
    for (let i = 0; i < m; i += 1) {
      result.push({
        type: "removed",
        content: midOrig[i],
        originalLineNumber: prefix + i + 1,
        currentLineNumber: null,
      });
    }
  } else {
    // Classic LCS length table (row-major flat Uint32Array for speed and low memory)
    const cols = n + 1;
    const dp = new Uint32Array((m + 1) * cols);

    for (let i = m - 1; i >= 0; i -= 1) {
      for (let j = n - 1; j >= 0; j -= 1) {
        if (midOrig[i] === midCurr[j]) {
          dp[i * cols + j] = dp[(i + 1) * cols + (j + 1)] + 1;
        } else {
          const down = dp[(i + 1) * cols + j];
          const right = dp[i * cols + (j + 1)];
          dp[i * cols + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midOrig[i] === midCurr[j]) {
        result.push({
          type: "unchanged",
          content: midOrig[i],
          originalLineNumber: prefix + i + 1,
          currentLineNumber: prefix + j + 1,
        });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
        result.push({
          type: "removed",
          content: midOrig[i],
          originalLineNumber: prefix + i + 1,
          currentLineNumber: null,
        });
        i += 1;
      } else {
        result.push({
          type: "added",
          content: midCurr[j],
          originalLineNumber: null,
          currentLineNumber: prefix + j + 1,
        });
        j += 1;
      }
    }
    while (i < m) {
      result.push({
        type: "removed",
        content: midOrig[i],
        originalLineNumber: prefix + i + 1,
        currentLineNumber: null,
      });
      i += 1;
    }
    while (j < n) {
      result.push({
        type: "added",
        content: midCurr[j],
        originalLineNumber: null,
        currentLineNumber: prefix + j + 1,
      });
      j += 1;
    }
  }

  for (let i = origEnd; i < origLines.length; i += 1) {
    const currIdx = currEnd + (i - origEnd);
    result.push({
      type: "unchanged",
      content: origLines[i],
      originalLineNumber: i + 1,
      currentLineNumber: currIdx + 1,
    });
  }

  return result;
}

/**
 * Counts added and removed lines in a computed diff.
 */
export function computeDiffSummary(diff: DiffLine[]): DiffSummary {
  let addedLines = 0;
  let removedLines = 0;
  for (const line of diff) {
    if (line.type === "added") addedLines += 1;
    else if (line.type === "removed") removedLines += 1;
  }
  return {
    addedLines,
    removedLines,
    hasChanges: addedLines > 0 || removedLines > 0,
  };
}

function getChangedFieldsForNode(
  original: WorkflowNodeSpec,
  draft: WorkflowNodeSpec,
): Set<string> {
  const changed = new Set<string>();
  const strEq = (a?: string, b?: string) => (a ?? "").trim() === (b ?? "").trim();

  if (original.type !== draft.type) changed.add("type");
  if (!strEq(original.title, draft.title)) changed.add("title");
  if (!strEq(original.summary, draft.summary)) changed.add("summary");
  if (!strEq(original.filePath, draft.filePath)) changed.add("filePath");
  if (!strEq(original.trigger, draft.trigger)) changed.add("trigger");
  if (!strEq(original.method, draft.method)) changed.add("method");
  if (!strEq(original.endpoint, draft.endpoint)) changed.add("endpoint");
  if (!strEq(original.auth, draft.auth)) changed.add("auth");
  if (!strEq(original.recovery, draft.recovery)) changed.add("recovery");
  if (
    !strEq(original.payload, draft.payload) ||
    !strEq(original.payloadLanguage, draft.payloadLanguage)
  ) {
    changed.add("payload");
  }
  if (
    !strEq(original.response, draft.response) ||
    !strEq(original.responseLanguage, draft.responseLanguage)
  ) {
    changed.add("response");
  }
  if (
    !strEq(original.snippet, draft.snippet) ||
    !strEq(original.snippetLanguage, draft.snippetLanguage)
  ) {
    changed.add("snippet");
  }
  if (
    JSON.stringify(original.parsingRules) !== JSON.stringify(draft.parsingRules)
  ) {
    changed.add("parsingRules");
  }
  if (
    JSON.stringify(original.displayRules) !== JSON.stringify(draft.displayRules)
  ) {
    changed.add("displayRules");
  }
  if (
    JSON.stringify(original.errorCases) !== JSON.stringify(draft.errorCases)
  ) {
    changed.add("errorCases");
  }

  return changed;
}

/**
 * Compares two parsed workflows structurally so the graph canvas and inspector
 * can highlight added, modified, and removed nodes, fields, and edges.
 */
export function computeWorkflowDiff(
  original: ParsedWorkflow,
  draft: ParsedWorkflow,
): WorkflowDiff {
  const originalNodesById = new Map(original.nodes.map((n) => [n.id, n]));
  const draftNodesById = new Map(draft.nodes.map((n) => [n.id, n]));

  const addedNodeIds = new Set<string>();
  const modifiedNodeIds = new Set<string>();
  const removedNodeIds = new Set<string>();
  const removedNodes: Array<{
    id: string;
    title: string;
    type: WorkflowNodeSpec["type"];
  }> = [];
  const changedNodeFields = new Map<string, Set<string>>();

  for (const draftNode of draft.nodes) {
    const origNode = originalNodesById.get(draftNode.id);
    if (!origNode) {
      addedNodeIds.add(draftNode.id);
      continue;
    }
    const fields = getChangedFieldsForNode(origNode, draftNode);
    if (fields.size > 0) {
      modifiedNodeIds.add(draftNode.id);
      changedNodeFields.set(draftNode.id, fields);
    }
  }

  for (const origNode of original.nodes) {
    if (!draftNodesById.has(origNode.id)) {
      removedNodeIds.add(origNode.id);
      removedNodes.push({
        id: origNode.id,
        title: origNode.title,
        type: origNode.type,
      });
    }
  }

  // Group edges by source->target key to tolerate re-ordering and parser index shifts
  const groupEdges = (edges: ParsedWorkflow["edges"]) => {
    const map = new Map<string, ParsedWorkflow["edges"]>();
    for (const e of edges) {
      const key = buildEdgeDiffKey(e.source, e.target);
      const list = map.get(key) ?? [];
      list.push(e);
      map.set(key, list);
    }
    return map;
  };

  const origEdgesByKey = groupEdges(original.edges);
  const draftEdgesByKey = groupEdges(draft.edges);

  const addedEdgeKeys = new Set<string>();
  const modifiedEdgeKeys = new Set<string>();
  const removedEdges: RemovedEdgeSummary[] = [];

  for (const [key, draftList] of draftEdgesByKey.entries()) {
    const origList = origEdgesByKey.get(key);
    if (!origList || origList.length === 0) {
      addedEdgeKeys.add(key);
      continue;
    }
    const origSignatures = origList
      .map((e) => `${e.kind}|${e.label.trim()}`)
      .sort()
      .join(";;");
    const draftSignatures = draftList
      .map((e) => `${e.kind}|${e.label.trim()}`)
      .sort()
      .join(";;");
    if (origSignatures !== draftSignatures) {
      modifiedEdgeKeys.add(key);
    }
  }

  for (const [key, origList] of origEdgesByKey.entries()) {
    if (!draftEdgesByKey.has(key)) {
      for (const e of origList) {
        removedEdges.push({
          source: e.source,
          target: e.target,
          label: e.label,
          kind: e.kind,
        });
      }
    }
  }

  const hasChanges =
    addedNodeIds.size > 0 ||
    modifiedNodeIds.size > 0 ||
    removedNodeIds.size > 0 ||
    addedEdgeKeys.size > 0 ||
    modifiedEdgeKeys.size > 0 ||
    removedEdges.length > 0;

  return {
    addedNodeIds,
    modifiedNodeIds,
    removedNodeIds,
    removedNodes,
    addedEdgeKeys,
    modifiedEdgeKeys,
    removedEdges,
    changedNodeFields,
    hasChanges,
  };
}
