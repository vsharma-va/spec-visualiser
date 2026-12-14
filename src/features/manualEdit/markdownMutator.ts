import { EdgeKind, NodeErrorCase, WorkflowNodeType } from "../../types/workflow";

export interface NewNodeInput {
  type: WorkflowNodeType;
  title: string;
  summary: string;
  customId?: string;
  filePath?: string;
  trigger?: string;
  method?: string;
  endpoint?: string;
  auth?: string;
  recovery?: string;
  payload?: string;
  payloadLanguage?: string;
  response?: string;
  responseLanguage?: string;
  parsingRules?: string[];
  displayRules?: string[];
  errorCases?: NodeErrorCase[];
  snippet?: string;
  snippetLanguage?: string;
}

export interface NewEdgeInput {
  source: string;
  target: string;
  label: string;
  kind: EdgeKind;
}

export interface NodeDetailsUpdate {
  title?: string;
  summary?: string;
  type?: WorkflowNodeType;
  filePath?: string;
  trigger?: string;
  method?: string;
  endpoint?: string;
  auth?: string;
  recovery?: string;
  payload?: string;
  payloadLanguage?: string;
  response?: string;
  responseLanguage?: string;
  parsingRules?: string[];
  displayRules?: string[];
  errorCases?: NodeErrorCase[];
  snippet?: string;
  snippetLanguage?: string;
}

export interface EdgeDetailsUpdate {
  label: string;
  kind: EdgeKind;
}

const NODE_ID_PREFIX: Record<WorkflowNodeType, string> = {
  ui: "ui",
  endpoint: "api",
  parser: "parse",
  service: "svc",
  display: "view",
  error: "err",
};

/**
 * Converts freeform text into a parser-safe snake_case node identifier.
 */
export function slugifyNodeId(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

/**
 * Generates a unique node ID that does not collide with any existing node ID.
 */
export function generateUniqueNodeId(
  type: WorkflowNodeType,
  existingIds: Iterable<string>,
  preferredTitle?: string,
): string {
  const taken = new Set(existingIds);
  const slug = preferredTitle ? slugifyNodeId(preferredTitle) : "";
  const base = slug || `${NODE_ID_PREFIX[type]}_node`;

  if (!taken.has(base)) {
    return base;
  }

  let suffix = 2;
  while (taken.has(`${base}_${suffix}`)) {
    suffix += 1;
  }
  return `${base}_${suffix}`;
}

/**
 * Sanitizes single-line frontmatter/metadata values so markdown structure stays valid.
 */
function sanitizeSingleLine(value: string): string {
  return value.replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Formats a pipe-delimited error case bullet matching parseWorkflowMarkdown.
 */
function formatErrorCaseLine(err: NodeErrorCase): string {
  const statusCode = sanitizeSingleLine(err.statusCode) || "ERR";
  const code = sanitizeSingleLine(err.code) || "ERROR";
  const target = err.targetNodeId ? sanitizeSingleLine(err.targetNodeId) : "";
  const description = sanitizeSingleLine(err.description) || "Unhandled error state";
  const recovery = err.recoveryAction ? sanitizeSingleLine(err.recoveryAction) : "";

  const parts = [statusCode, code, target, description];
  if (recovery) {
    parts.push(recovery);
  }
  return `- ${parts.join(" | ")}`;
}

/**
 * Builds a clean `## Node: <id>` markdown block matching the repository's spec syntax,
 * serializing all supported metadata fields and subsections when populated.
 */
export function formatNodeMarkdownBlock(
  nodeId: string,
  input: NewNodeInput,
): string {
  const lines: string[] = [`## Node: ${nodeId}`, `type: ${input.type}`];
  const title = sanitizeSingleLine(input.title) || nodeId;
  lines.push(`title: ${title}`);

  const filePath = input.filePath ? sanitizeSingleLine(input.filePath) : "";
  if (filePath) {
    lines.push(`filePath: ${filePath}`);
  }

  const trigger = input.trigger ? sanitizeSingleLine(input.trigger) : "";
  if (trigger) {
    lines.push(`trigger: ${trigger}`);
  }

  const method = input.method ? sanitizeSingleLine(input.method).toUpperCase() : "";
  const endpoint = input.endpoint ? sanitizeSingleLine(input.endpoint) : "";
  if (method && (input.type === "endpoint" || endpoint)) {
    lines.push(`method: ${method}`);
  }
  if (endpoint) {
    lines.push(`endpoint: ${endpoint}`);
  }

  const auth = input.auth ? sanitizeSingleLine(input.auth) : "";
  if (auth) {
    lines.push(`auth: ${auth}`);
  }

  const recovery = input.recovery ? sanitizeSingleLine(input.recovery) : "";
  if (recovery) {
    lines.push(`recovery: ${recovery}`);
  }

  const summary = sanitizeSingleLine(input.summary);
  if (summary) {
    lines.push(`summary: ${summary}`);
  }

  const sections: string[] = [lines.join("\n")];

  const payload = input.payload?.trim();
  if (payload) {
    const lang = sanitizeSingleLine(input.payloadLanguage || "json") || "json";
    sections.push(`### Payload\n\`\`\`${lang}\n${payload}\n\`\`\``);
  }

  const response = input.response?.trim();
  if (response) {
    const lang = sanitizeSingleLine(input.responseLanguage || "json") || "json";
    sections.push(`### Response\n\`\`\`${lang}\n${response}\n\`\`\``);
  }

  const parsingRules = (input.parsingRules ?? [])
    .map((rule) => sanitizeSingleLine(rule))
    .filter(Boolean);
  if (parsingRules.length > 0) {
    sections.push(
      `### Parsing\n${parsingRules.map((rule) => `- ${rule}`).join("\n")}`,
    );
  }

  const displayRules = (input.displayRules ?? [])
    .map((rule) => sanitizeSingleLine(rule))
    .filter(Boolean);
  if (displayRules.length > 0) {
    sections.push(
      `### Displays\n${displayRules.map((rule) => `- ${rule}`).join("\n")}`,
    );
  }

  const errorCases = (input.errorCases ?? []).filter(
    (err) =>
      err.statusCode.trim() || err.code.trim() || err.description.trim(),
  );
  if (errorCases.length > 0) {
    sections.push(
      `### Errors\n${errorCases.map(formatErrorCaseLine).join("\n")}`,
    );
  }

  const snippet = input.snippet?.trim();
  if (snippet) {
    const lang =
      sanitizeSingleLine(input.snippetLanguage || "typescript") || "typescript";
    sections.push(`### Snippet\n\`\`\`${lang}\n${snippet}\n\`\`\``);
  }

  return sections.join("\n\n");
}

/**
 * Formats a flow transition line compatible with parseWorkflowMarkdown.
 */
export function formatEdgeMarkdownLine(input: NewEdgeInput): string {
  const rawLabel = sanitizeSingleLine(input.label)
    .replace(/[[\]]/g, "")
    .trim();
  const label = rawLabel || (input.kind === "error" ? "Error" : "Next");
  return `- ${input.source} -> ${input.target} : ${label} [${input.kind}]`;
}

/**
 * Finds line index of the first `## Flows` (or alias) heading outside code fences.
 */
function findFlowsHeadingIndex(lines: string[]): number {
  let inCodeFence = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    const match = trimmed.match(/^##\s+(.+)$/);
    if (!match) continue;
    const heading = match[1].trim().toLowerCase();
    if (
      heading === "flows" ||
      heading === "edges" ||
      heading === "workflow" ||
      heading === "connections"
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Extracts node IDs from an H2 heading using the same rules as parseWorkflowMarkdown.
 */
function extractNodeIdFromHeading(trimmedLine: string): string | null {
  const headingMatch = trimmedLine.match(/^##\s+(.+)$/);
  if (!headingMatch) return null;
  const headingText = headingMatch[1].trim();
  const lower = headingText.toLowerCase();
  if (
    lower === "flows" ||
    lower === "edges" ||
    lower === "workflow" ||
    lower === "connections" ||
    lower === "overview" ||
    lower === "context"
  ) {
    return null;
  }

  const bracketMatch = headingText.match(
    /^\[([^\]]+)\]\s*([A-Za-z0-9_.-]+)(?:\s*[:|-]\s*(.+))?$/,
  );
  if (bracketMatch) return bracketMatch[2].trim();

  const prefixMatch = headingText.match(
    /^Node\s*:\s*([A-Za-z0-9_.-]+)(?:\s*\(([^)]+)\))?(?:\s*[-|:]\s*(.+))?$/i,
  );
  if (prefixMatch) return prefixMatch[1].trim();

  return headingText
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Appends a new node block into the markdown string without mutating existing nodes or flows.
 * Inserts before `## Flows` when present so node definitions stay grouped cleanly.
 */
export function appendNodeToMarkdown(
  markdown: string,
  input: NewNodeInput,
  existingIds: Iterable<string>,
): { markdown: string; nodeId: string } {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const candidate = input.customId?.trim() || input.title;
  const nodeId = generateUniqueNodeId(input.type, existingIds, candidate);
  const block = formatNodeMarkdownBlock(nodeId, input);

  if (!normalized.trim()) {
    return { markdown: `${block}\n`, nodeId };
  }

  const lines = normalized.split("\n");
  const flowsIdx = findFlowsHeadingIndex(lines);

  if (flowsIdx === -1) {
    const trimmedEnd = normalized.replace(/\s+$/, "");
    return {
      markdown: `${trimmedEnd}\n\n${block}\n`,
      nodeId,
    };
  }

  const before = lines.slice(0, flowsIdx).join("\n").replace(/\s+$/, "");
  const after = lines.slice(flowsIdx).join("\n");
  return {
    markdown: `${before}\n\n${block}\n\n${after}`,
    nodeId,
  };
}

/**
 * Appends a new edge line under `## Flows`, creating the section if it does not yet exist.
 */
export function appendEdgeToMarkdown(
  markdown: string,
  input: NewEdgeInput,
): { markdown: string; edgeLine: string } {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const edgeLine = formatEdgeMarkdownLine(input);
  const lines = normalized.split("\n");
  const flowsIdx = findFlowsHeadingIndex(lines);

  if (flowsIdx === -1) {
    const trimmedEnd = normalized.replace(/\s+$/, "");
    const next = trimmedEnd
      ? `${trimmedEnd}\n\n## Flows\n${edgeLine}\n`
      : `## Flows\n${edgeLine}\n`;
    return { markdown: next, edgeLine };
  }

  // Find the end of the Flows section (next H2 heading or EOF)
  let insertAt = lines.length;
  let inCodeFence = false;
  for (let i = flowsIdx + 1; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (!inCodeFence && /^##\s+/.test(trimmed)) {
      insertAt = i;
      break;
    }
  }

  // Step back over trailing blank lines inside the Flows section
  while (insertAt > flowsIdx + 1 && lines[insertAt - 1].trim() === "") {
    insertAt -= 1;
  }

  lines.splice(insertAt, 0, edgeLine);
  return { markdown: lines.join("\n"), edgeLine };
}

/**
 * Classifies an H3 heading line into one of the standard subsection slots
 * matching parseWorkflowMarkdown's rules.
 */
function classifySubsectionHeading(
  headingText: string,
): "payload" | "response" | "parsing" | "displays" | "errors" | "snippet" | "other" {
  const sub = headingText.trim().toLowerCase();
  if (sub.includes("payload") || sub.includes("request")) return "payload";
  if (sub.includes("response") || sub.includes("output")) return "response";
  if (sub.includes("pars") || sub.includes("transform") || sub.includes("map")) {
    return "parsing";
  }
  if (
    sub.includes("display") ||
    sub.includes("ui") ||
    sub.includes("render") ||
    sub.includes("state")
  ) {
    return "displays";
  }
  if (sub.includes("error") || sub.includes("fail")) return "errors";
  if (sub.includes("snippet")) return "snippet";
  return "other";
}

/**
 * Updates metadata fields (title, summary, type, filePath, trigger, method, endpoint, auth, recovery)
 * and subsections (Payload, Response, Parsing, Displays, Errors, Snippet) inside an existing node
 * block. Fields omitted (undefined) stay untouched; fields set to empty string/array are removed;
 * missing fields that are now populated get cleanly inserted.
 */
export function updateNodeDetailsInMarkdown(
  markdown: string,
  nodeId: string,
  updates: NodeDetailsUpdate,
): string {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  let startIdx = -1;
  let endIdx = lines.length;
  let inCodeFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    if (/^##\s+/.test(trimmed)) {
      if (startIdx !== -1) {
        endIdx = i;
        break;
      }
      const id = extractNodeIdFromHeading(trimmed);
      if (id === nodeId) {
        startIdx = i;
      }
    }
  }

  if (startIdx === -1) {
    return markdown;
  }

  // Locate the end of the node's metadata area (before the first H3 heading)
  let metaEndIdx = endIdx;
  inCodeFence = false;
  for (let i = startIdx + 1; i < endIdx; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (!inCodeFence && /^###\s+/.test(trimmed)) {
      metaEndIdx = i;
      break;
    }
  }

  const metaLines = lines.slice(startIdx + 1, metaEndIdx);
  const nextMetaLines: string[] = [];

  const keysToReplace = new Map<string, string | undefined>();
  if (updates.type !== undefined) {
    keysToReplace.set("type", updates.type);
  }
  if (updates.title !== undefined) {
    keysToReplace.set("title", sanitizeSingleLine(updates.title));
  }
  if (updates.filePath !== undefined) {
    keysToReplace.set("filepath", sanitizeSingleLine(updates.filePath));
  }
  if (updates.trigger !== undefined) {
    keysToReplace.set("trigger", sanitizeSingleLine(updates.trigger));
  }
  if (updates.method !== undefined) {
    keysToReplace.set("method", sanitizeSingleLine(updates.method).toUpperCase());
  }
  if (updates.endpoint !== undefined) {
    keysToReplace.set("endpoint", sanitizeSingleLine(updates.endpoint));
  }
  if (updates.auth !== undefined) {
    keysToReplace.set("auth", sanitizeSingleLine(updates.auth));
  }
  if (updates.recovery !== undefined) {
    keysToReplace.set("recovery", sanitizeSingleLine(updates.recovery));
  }
  if (updates.summary !== undefined) {
    keysToReplace.set("summary", sanitizeSingleLine(updates.summary));
  }

  const handledKeys = new Set<string>();
  const keyAliasMap: Record<string, string> = {
    label: "title",
    description: "summary",
    url: "endpoint",
    path: "endpoint",
    headers: "auth",
    action: "recovery",
  };

  for (const rawLine of metaLines) {
    const trimmed = rawLine.trim();
    const kv = trimmed.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (kv) {
      const rawKey = kv[1].toLowerCase();
      const canonicalKey = keyAliasMap[rawKey] ?? rawKey;
      if (keysToReplace.has(canonicalKey)) {
        const nextVal = keysToReplace.get(canonicalKey);
        if (!handledKeys.has(canonicalKey)) {
          handledKeys.add(canonicalKey);
          if (nextVal) {
            const outputKey =
              canonicalKey === "filepath" ? "filePath" : canonicalKey;
            nextMetaLines.push(`${outputKey}: ${nextVal}`);
          }
        }
        continue;
      }
    }
    nextMetaLines.push(rawLine);
  }

  // Trim trailing empty lines inside meta section before appending missing updated fields
  while (
    nextMetaLines.length > 0 &&
    nextMetaLines[nextMetaLines.length - 1].trim() === ""
  ) {
    nextMetaLines.pop();
  }

  const orderedInsertKeys = [
    "type",
    "title",
    "filepath",
    "trigger",
    "method",
    "endpoint",
    "auth",
    "recovery",
    "summary",
  ];
  for (const key of orderedInsertKeys) {
    if (keysToReplace.has(key) && !handledKeys.has(key)) {
      const val = keysToReplace.get(key);
      if (val) {
        const outputKey = key === "filepath" ? "filePath" : key;
        nextMetaLines.push(`${outputKey}: ${val}`);
      }
    }
  }

  // Parse existing H3 subsections within this node block
  type SubKey =
    | "payload"
    | "response"
    | "parsing"
    | "displays"
    | "errors"
    | "snippet";

  const hasSubsectionUpdates =
    updates.payload !== undefined ||
    updates.response !== undefined ||
    updates.parsingRules !== undefined ||
    updates.displayRules !== undefined ||
    updates.errorCases !== undefined ||
    updates.snippet !== undefined;

  if (!hasSubsectionUpdates) {
    // Keep a clean blank line before the next heading (H3 or H2)
    if (metaEndIdx < lines.length && lines[metaEndIdx].trim() !== "") {
      nextMetaLines.push("");
    }
    return [
      ...lines.slice(0, startIdx + 1),
      ...nextMetaLines,
      ...lines.slice(metaEndIdx),
    ].join("\n");
  }

  const existingSubsections: Array<{
    kind: SubKey | "other";
    rawBlock: string;
  }> = [];

  if (metaEndIdx < endIdx) {
    let curStart = metaEndIdx;
    let curKind = classifySubsectionHeading(
      lines[metaEndIdx].trim().replace(/^###\s+/, ""),
    );
    inCodeFence = false;

    for (let i = metaEndIdx + 1; i < endIdx; i += 1) {
      const trimmed = lines[i].trim();
      if (trimmed.startsWith("```")) {
        inCodeFence = !inCodeFence;
        continue;
      }
      if (!inCodeFence && /^###\s+/.test(trimmed)) {
        const rawBlock = lines.slice(curStart, i).join("\n").trimEnd();
        existingSubsections.push({ kind: curKind, rawBlock });
        curStart = i;
        curKind = classifySubsectionHeading(trimmed.replace(/^###\s+/, ""));
      }
    }
    const lastBlock = lines.slice(curStart, endIdx).join("\n").trimEnd();
    existingSubsections.push({ kind: curKind, rawBlock: lastBlock });
  }

  // Build replacement blocks for any subsection included in `updates`
  const subsectionReplacements = new Map<SubKey, string | null>();
  if (updates.payload !== undefined) {
    const trimmed = updates.payload.trim();
    const lang = sanitizeSingleLine(updates.payloadLanguage || "json") || "json";
    subsectionReplacements.set(
      "payload",
      trimmed ? `### Payload\n\`\`\`${lang}\n${trimmed}\n\`\`\`` : null,
    );
  }
  if (updates.response !== undefined) {
    const trimmed = updates.response.trim();
    const lang = sanitizeSingleLine(updates.responseLanguage || "json") || "json";
    subsectionReplacements.set(
      "response",
      trimmed ? `### Response\n\`\`\`${lang}\n${trimmed}\n\`\`\`` : null,
    );
  }
  if (updates.parsingRules !== undefined) {
    const rules = updates.parsingRules
      .map((rule) => sanitizeSingleLine(rule))
      .filter(Boolean);
    subsectionReplacements.set(
      "parsing",
      rules.length > 0
        ? `### Parsing\n${rules.map((rule) => `- ${rule}`).join("\n")}`
        : null,
    );
  }
  if (updates.displayRules !== undefined) {
    const rules = updates.displayRules
      .map((rule) => sanitizeSingleLine(rule))
      .filter(Boolean);
    subsectionReplacements.set(
      "displays",
      rules.length > 0
        ? `### Displays\n${rules.map((rule) => `- ${rule}`).join("\n")}`
        : null,
    );
  }
  if (updates.errorCases !== undefined) {
    const valid = updates.errorCases.filter(
      (err) =>
        err.statusCode.trim() || err.code.trim() || err.description.trim(),
    );
    subsectionReplacements.set(
      "errors",
      valid.length > 0
        ? `### Errors\n${valid.map(formatErrorCaseLine).join("\n")}`
        : null,
    );
  }
  if (updates.snippet !== undefined) {
    const trimmed = updates.snippet.trim();
    const lang =
      sanitizeSingleLine(updates.snippetLanguage || "typescript") || "typescript";
    subsectionReplacements.set(
      "snippet",
      trimmed ? `### Snippet\n\`\`\`${lang}\n${trimmed}\n\`\`\`` : null,
    );
  }

  const handledSubs = new Set<SubKey>();
  const nextSubBlocks: string[] = [];

  for (const sub of existingSubsections) {
    if (sub.kind !== "other" && subsectionReplacements.has(sub.kind)) {
      if (!handledSubs.has(sub.kind)) {
        handledSubs.add(sub.kind);
        const replacement = subsectionReplacements.get(sub.kind);
        if (replacement) {
          nextSubBlocks.push(replacement);
        }
      }
      continue;
    }
    nextSubBlocks.push(sub.rawBlock);
  }

  // Append newly populated subsections that were previously absent
  const canonicalSubOrder: SubKey[] = [
    "payload",
    "response",
    "parsing",
    "displays",
    "errors",
    "snippet",
  ];
  for (const key of canonicalSubOrder) {
    if (subsectionReplacements.has(key) && !handledSubs.has(key)) {
      const replacement = subsectionReplacements.get(key);
      if (replacement) {
        nextSubBlocks.push(replacement);
      }
    }
  }

  const headerAndMeta = [lines[startIdx], ...nextMetaLines].join("\n").trimEnd();
  const nodeSectionParts = [headerAndMeta, ...nextSubBlocks];
  const nodeSectionText = nodeSectionParts.join("\n\n");

  const before = lines.slice(0, startIdx).join("\n");
  const after = lines.slice(endIdx).join("\n");

  const segments: string[] = [];
  if (before.length > 0) {
    segments.push(before.replace(/\s+$/, ""));
  }
  segments.push(nodeSectionText);
  if (after.length > 0) {
    segments.push(after.replace(/^\n+/, ""));
  }

  const joined = segments.join("\n\n");
  return normalized.endsWith("\n") && !joined.endsWith("\n")
    ? `${joined}\n`
    : joined;
}

/**
 * Updates an existing flow edge line under `## Flows` (or appends it if the edge
 * was auto-generated from an endpoint's `### Errors` entry).
 */
export function updateEdgeInMarkdown(
  markdown: string,
  edge: { source: string; target: string; lineNumber: number },
  updates: EdgeDetailsUpdate,
): string {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const targetIdx = edge.lineNumber - 1;
  const replacementLine = formatEdgeMarkdownLine({
    source: edge.source,
    target: edge.target,
    label: updates.label,
    kind: updates.kind,
  });

  if (targetIdx >= 0 && targetIdx < lines.length) {
    const candidate = lines[targetIdx].trim().replace(/^[-*]\s+/, "");
    const isExactFlowLine = new RegExp(
      `^${edge.source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*->\\s*${edge.target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
    ).test(candidate);
    if (isExactFlowLine) {
      lines[targetIdx] = replacementLine;
      return lines.join("\n");
    }
  }

  // Fallback: locate matching flow line inside ## Flows, otherwise append
  const flowsIdx = findFlowsHeadingIndex(lines);
  if (flowsIdx !== -1) {
    const pattern = new RegExp(
      `^[-*]?\\s*${edge.source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*->\\s*${edge.target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
    );
    for (let i = flowsIdx + 1; i < lines.length; i += 1) {
      const trimmed = lines[i].trim();
      if (/^##\s+/.test(trimmed)) break;
      if (pattern.test(trimmed)) {
        lines[i] = replacementLine;
        return lines.join("\n");
      }
    }
  }

  return appendEdgeToMarkdown(normalized, {
    source: edge.source,
    target: edge.target,
    label: updates.label,
    kind: updates.kind,
  }).markdown;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Deletes a node block from markdown, removes any `## Flows` edges referencing it,
 * and clears dangling targetNodeId references inside remaining `### Errors` rows
 * so the deleted node does not leave broken links or diagnostics.
 */
export function deleteNodeFromMarkdown(
  markdown: string,
  nodeId: string,
): { markdown: string; removedEdgesCount: number } {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  let startIdx = -1;
  let endIdx = lines.length;
  let inCodeFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    if (/^##\s+/.test(trimmed)) {
      if (startIdx !== -1) {
        endIdx = i;
        break;
      }
      if (extractNodeIdFromHeading(trimmed) === nodeId) {
        startIdx = i;
      }
    }
  }

  let nextLines = lines;
  if (startIdx !== -1) {
    // Also trim trailing blank line(s) right before the next heading
    let removeStart = startIdx;
    while (removeStart > 0 && lines[removeStart - 1].trim() === "") {
      removeStart -= 1;
    }
    const before = lines.slice(0, removeStart);
    const after = lines.slice(endIdx);
    nextLines =
      before.length > 0 && after.length > 0
        ? [...before, "", ...after]
        : [...before, ...after];
  }

  // Remove connected edges inside ## Flows and clear dangling targetNodeId inside ### Errors
  const escapedId = escapeRegExp(nodeId);
  const flowEdgePattern = new RegExp(
    `^[-*]?\\s*(?:${escapedId}\\s*->\\s*[A-Za-z0-9_.-]+|[A-Za-z0-9_.-]+\\s*->\\s*${escapedId})\\b`,
  );

  let section: "other" | "flows" | "errors" = "other";
  let removedEdgesCount = 0;
  inCodeFence = false;
  const cleanedLines: string[] = [];

  for (const rawLine of nextLines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      cleanedLines.push(rawLine);
      continue;
    }
    if (!inCodeFence) {
      if (/^##\s+/.test(trimmed)) {
        const heading = trimmed.replace(/^##\s+/, "").trim().toLowerCase();
        section =
          heading === "flows" ||
          heading === "edges" ||
          heading === "workflow" ||
          heading === "connections"
            ? "flows"
            : "other";
        cleanedLines.push(rawLine);
        continue;
      }
      if (/^###\s+/.test(trimmed) && section !== "flows") {
        const sub = trimmed.replace(/^###\s+/, "").trim().toLowerCase();
        section = sub.includes("error") || sub.includes("fail") ? "errors" : "other";
        cleanedLines.push(rawLine);
        continue;
      }
      if (section === "flows" && flowEdgePattern.test(trimmed)) {
        removedEdgesCount += 1;
        continue;
      }
      if (section === "errors" && /^[-*]\s+/.test(trimmed) && trimmed.includes("|")) {
        const bulletPrefix = rawLine.match(/^\s*[-*]\s+/)?.[0] ?? "- ";
        const body = rawLine.slice(bulletPrefix.length);
        const parts = body.split("|").map((part) => part.trim());
        if (parts.length >= 3 && parts[2] === nodeId) {
          parts[2] = "";
          cleanedLines.push(`${bulletPrefix}${parts.join(" | ")}`);
          continue;
        }
      }
    }
    cleanedLines.push(rawLine);
  }

  // Collapse 3+ consecutive blank lines down to 2 for tidy markdown output
  const result = cleanedLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd();
  return {
    markdown: result ? `${result}\n` : "",
    removedEdgesCount,
  };
}

/**
 * Deletes an edge line from `## Flows`, and if the edge was auto-linked from a
 * source node's `### Errors` row, clears its targetNodeId so it does not reappear.
 */
export function deleteEdgeFromMarkdown(
  markdown: string,
  edge: { source: string; target: string; lineNumber: number },
): string {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const escapedSource = escapeRegExp(edge.source);
  const escapedTarget = escapeRegExp(edge.target);
  const exactFlowPattern = new RegExp(
    `^[-*]?\\s*${escapedSource}\\s*->\\s*${escapedTarget}\\b`,
  );

  // 1. Exact lineNumber match (fast path for explicit ## Flows lines)
  const targetIdx = edge.lineNumber - 1;
  if (targetIdx >= 0 && targetIdx < lines.length) {
    if (exactFlowPattern.test(lines[targetIdx].trim())) {
      lines.splice(targetIdx, 1);
      return lines.join("\n").replace(/\n{3,}/g, "\n\n");
    }
  }

  // 2. Fallback: search ## Flows for matching source -> target
  const flowsIdx = findFlowsHeadingIndex(lines);
  if (flowsIdx !== -1) {
    let inCodeFence = false;
    for (let i = flowsIdx + 1; i < lines.length; i += 1) {
      const trimmed = lines[i].trim();
      if (trimmed.startsWith("```")) {
        inCodeFence = !inCodeFence;
        continue;
      }
      if (inCodeFence) continue;
      if (/^##\s+/.test(trimmed)) break;
      if (exactFlowPattern.test(trimmed)) {
        lines.splice(i, 1);
        return lines.join("\n").replace(/\n{3,}/g, "\n\n");
      }
    }
  }

  // 3. Auto-linked error edge: clear targetNodeId in source node's ### Errors row
  let inSourceNode = false;
  let inErrorsSub = false;
  let inCodeFence = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    if (/^##\s+/.test(trimmed)) {
      inSourceNode = extractNodeIdFromHeading(trimmed) === edge.source;
      inErrorsSub = false;
      continue;
    }
    if (inSourceNode && /^###\s+/.test(trimmed)) {
      const sub = trimmed.replace(/^###\s+/, "").trim().toLowerCase();
      inErrorsSub = sub.includes("error") || sub.includes("fail");
      continue;
    }
    if (inSourceNode && inErrorsSub && /^[-*]\s+/.test(trimmed) && trimmed.includes("|")) {
      const bulletPrefix = lines[i].match(/^\s*[-*]\s+/)?.[0] ?? "- ";
      const parts = lines[i]
        .slice(bulletPrefix.length)
        .split("|")
        .map((part) => part.trim());
      if (parts.length >= 3 && parts[2] === edge.target) {
        parts[2] = "";
        lines[i] = `${bulletPrefix}${parts.join(" | ")}`;
      }
    }
  }

  return lines.join("\n");
}

/**
 * Computes a non-destructive default filename for saving the updated markdown draft.
 */
export function buildDraftDownloadFileName(originalFileName: string): string {
  const cleaned = originalFileName.trim() || "workflow-spec.md";
  if (/-edited\.md$/i.test(cleaned)) {
    return cleaned;
  }
  const base = cleaned.replace(/\.(md|markdown|txt)$/i, "");
  return `${base}-edited.md`;
}
