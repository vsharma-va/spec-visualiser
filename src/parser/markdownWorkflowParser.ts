import {
  EdgeKind,
  LayoutDirection,
  NodeErrorCase,
  ParseDiagnostic,
  ParsedWorkflow,
  WorkflowEdgeSpec,
  WorkflowMetadata,
  WorkflowNodeSpec,
  WorkflowNodeType,
} from "../types/workflow";

const VALID_NODE_TYPES: Record<string, WorkflowNodeType> = {
  ui: "ui",
  table: "ui",
  modal: "ui",
  form: "ui",
  view: "display",
  display: "display",
  store: "display",
  endpoint: "endpoint",
  api: "endpoint",
  request: "endpoint",
  parser: "parser",
  transform: "parser",
  mapper: "parser",
  service: "service",
  ledger: "service",
  worker: "service",
  error: "error",
  fallback: "error",
};

const VALID_EDGE_KINDS: Record<string, EdgeKind> = {
  happy: "happy",
  data: "happy",
  call: "happy",
  success: "success",
  ok: "success",
  "200": "success",
  "201": "success",
  error: "error",
  err: "error",
  fail: "error",
  failure: "error",
  async: "async",
  webhook: "async",
  retry: "async",
  warn: "async",
};

function normalizeNodeType(raw?: string): WorkflowNodeType {
  if (!raw) return "ui";
  const cleaned = raw.trim().toLowerCase();
  return VALID_NODE_TYPES[cleaned] ?? "ui";
}

function normalizeEdgeKind(raw?: string, label?: string): EdgeKind {
  if (raw) {
    const cleaned = raw.trim().toLowerCase();
    if (VALID_EDGE_KINDS[cleaned]) return VALID_EDGE_KINDS[cleaned];
  }
  if (label) {
    const lower = label.toLowerCase();
    if (
      /\b(4\d\d|5\d\d|error|fail|reject|timeout|hold|denied|insufficient)\b/.test(
        lower,
      )
    ) {
      return "error";
    }
    if (/\b(2\d\d|ok|created|success|parsed|verified)\b/.test(lower)) {
      return "success";
    }
    if (/\b(async|webhook|retry|queued|poll)\b/.test(lower)) {
      return "async";
    }
  }
  return "happy";
}

function parseBulletText(line: string): string | null {
  const match = line.match(/^\s*[-*]\s+(.+)$/);
  return match ? match[1].trim() : null;
}

function parseSnippetText(line: string): string | null {}

function parseErrorLine(raw: string): NodeErrorCase {
  // Format 1: 422 | INSUFFICIENT_FUNDS | err_node_id | Description | Recovery
  if (raw.includes("|")) {
    const parts = raw.split("|").map((p) => p.trim());
    return {
      statusCode: parts[0] || "ERR",
      code: parts[1] || "UNKNOWN_ERROR",
      targetNodeId: parts[2] || undefined,
      description: parts[3] || parts[2] || "Unhandled error state",
      recoveryAction: parts[4] || undefined,
    };
  }

  // Format 2: 422 INSUFFICIENT_FUNDS -> err_node_id: Description
  const arrowMatch = raw.match(
    /^([A-Za-z0-9_-]+)\s+([A-Za-z0-9_.-]+)?\s*->\s*([A-Za-z0-9_-]+)\s*[:|-]\s*(.+)$/,
  );
  if (arrowMatch) {
    return {
      statusCode: arrowMatch[1],
      code: arrowMatch[2] || "ERROR",
      targetNodeId: arrowMatch[3],
      description: arrowMatch[4].trim(),
    };
  }

  // Format 3: 422 INSUFFICIENT_FUNDS: Description
  const colonMatch = raw.match(
    /^(\d{3}|[A-Z0-9_]+)\s*([A-Z0-9_]+)?\s*:\s*(.+)$/,
  );
  if (colonMatch) {
    return {
      statusCode: colonMatch[1],
      code: colonMatch[2] || "ERROR",
      description: colonMatch[3].trim(),
    };
  }

  return {
    statusCode: "ERR",
    code: "ERROR",
    description: raw,
  };
}

export function parseWorkflowMarkdown(markdown: string): ParsedWorkflow {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const diagnostics: ParseDiagnostic[] = [];

  const metadata: WorkflowMetadata = {
    title: "Untitled Feature Flow",
    domain: "Banking Workflow",
    feature: "Feature Spec",
    owner: "Engineering Pod",
    direction: "LR",
    jira: "",
  };

  let idx = 0;

  // 1. Parse optional YAML-style frontmatter
  if (lines[0]?.trim() === "---") {
    idx = 1;
    while (idx < lines.length && lines[idx].trim() !== "---") {
      const line = lines[idx];
      const kv = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
      if (kv) {
        const key = kv[1].toLowerCase();
        const val = kv[2].trim().replace(/^["']|["']$/g, "");
        if (key === "title") metadata.title = val;
        else if (key === "domain") metadata.domain = val;
        else if (key === "feature") metadata.feature = val;
        else if (key === "jira") {
          metadata.jira = val;
          if (metadata.feature === "Feature Spec") metadata.feature = val;
        } else if (key === "owner") metadata.owner = val;
        else if (key === "direction") {
          const upper = val.toUpperCase();
          metadata.direction =
            upper === "TB" ? "TB" : ("LR" as LayoutDirection);
        }
      }
      idx++;
    }
    if (idx < lines.length && lines[idx].trim() === "---") {
      idx++;
    }
  }

  const nodes: WorkflowNodeSpec[] = [];
  const edges: WorkflowEdgeSpec[] = [];
  const seenNodeIds = new Set<string>();

  type SectionMode = "none" | "overview" | "node" | "flows";

  type SubSectionMode =
    | "meta"
    | "payload"
    | "response"
    | "parsing"
    | "displays"
    | "errors"
    | "recovery"
    | "snippet";

  let sectionMode: SectionMode = "none";
  let subMode: SubSectionMode = "meta";
  let currentNode: WorkflowNodeSpec | null = null;
  let inCodeFence = false;
  let codeFenceLang = "";
  let codeBuffer: string[] = [];
  const overviewLines: string[] = [];

  const flushCodeBuffer = () => {
    if (!currentNode || codeBuffer.length === 0) {
      codeBuffer = [];
      return;
    }
    const content = codeBuffer.join("\n").trim();
    if (subMode === "payload") {
      currentNode.payload = content;
      currentNode.payloadLanguage = codeFenceLang || "json";
    } else if (subMode === "response") {
      currentNode.response = content;
      currentNode.responseLanguage = codeFenceLang || "json";
    } else if (subMode === "parsing" && !currentNode.parsingRules.length) {
      currentNode.parsingRules.push(
        ...content
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean),
      );
    } else if (subMode === "snippet") {
      currentNode.snippet = content;
      currentNode.snippetLanguage = codeFenceLang;
    }
    codeBuffer = [];
  };

  const commitCurrentNode = () => {
    flushCodeBuffer();
    if (currentNode) {
      if (!currentNode.title) {
        currentNode.title = currentNode.id;
      }
      nodes.push(currentNode);
      currentNode = null;
    }
  };

  for (; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    // Handle fenced code blocks inside nodes
    if (trimmed.startsWith("```")) {
      if (!inCodeFence) {
        inCodeFence = true;
        codeFenceLang = trimmed.slice(3).trim();
        codeBuffer = [];
      } else {
        inCodeFence = false;
        flushCodeBuffer();
      }
      continue;
    }

    if (inCodeFence) {
      codeBuffer.push(rawLine);
      continue;
    }

    // Top-level H1 heading -> Overview or Feature Title fallback
    if (/^#\s+/.test(trimmed)) {
      const heading = trimmed.replace(/^#\s+/, "").trim();
      if (heading.toLowerCase() === "overview") {
        commitCurrentNode();
        sectionMode = "overview";
      } else if (metadata.title === "Untitled Feature Flow") {
        metadata.title = heading;
        sectionMode = "overview";
      } else {
        commitCurrentNode();
        sectionMode = "overview";
      }
      continue;
    }

    // H2 heading -> Node or Flows or Overview
    if (/^##\s+/.test(trimmed)) {
      commitCurrentNode();
      subMode = "meta";
      const headingText = trimmed.replace(/^##\s+/, "").trim();
      const lowerHeading = headingText.toLowerCase();

      if (
        lowerHeading === "flows" ||
        lowerHeading === "edges" ||
        lowerHeading === "workflow" ||
        lowerHeading === "connections"
      ) {
        sectionMode = "flows";
        continue;
      }

      if (lowerHeading === "overview" || lowerHeading === "context") {
        sectionMode = "overview";
        continue;
      }

      // Parse Node header:
      // Supports:
      //   ## Node: accounts_table
      //   ## [endpoint] initiate_wire_api: Initiate Wire
      //   ## accounts_table
      let nodeId = headingText;
      let explicitType: WorkflowNodeType | undefined;
      let explicitTitle: string | undefined;

      const bracketMatch = headingText.match(
        /^\[([^\]]+)\]\s*([A-Za-z0-9_.-]+)(?:\s*[:|-]\s*(.+))?$/,
      );
      const prefixMatch = headingText.match(
        /^Node\s*:\s*([A-Za-z0-9_.-]+)(?:\s*\(([^)]+)\))?(?:\s*[-|:]\s*(.+))?$/i,
      );

      if (bracketMatch) {
        explicitType = normalizeNodeType(bracketMatch[1]);
        nodeId = bracketMatch[2].trim();
        explicitTitle = bracketMatch[3]?.trim();
      } else if (prefixMatch) {
        nodeId = prefixMatch[1].trim();
        if (prefixMatch[2]) explicitType = normalizeNodeType(prefixMatch[2]);
        explicitTitle = prefixMatch[3]?.trim();
      } else {
        nodeId = headingText
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, "_")
          .replace(/^_+|_+$/g, "");
        explicitTitle = headingText;
      }

      if (seenNodeIds.has(nodeId)) {
        diagnostics.push({
          severity: "error",
          message: `Duplicate node ID "${nodeId}". Node IDs must be unique.`,
          lineNumber: lineNum,
          nodeId,
        });
      }
      seenNodeIds.add(nodeId);

      sectionMode = "node";
      currentNode = {
        id: nodeId,
        type: explicitType ?? "ui",
        title: explicitTitle ?? "",
        summary: "",
        parsingRules: [],
        displayRules: [],
        errorCases: [],
        lineNumber: lineNum,
        filePath: "",
      };
      continue;
    }

    // H3 sub-heading inside a Node
    if (/^###\s+/.test(trimmed) && sectionMode === "node" && currentNode) {
      const sub = trimmed
        .replace(/^###\s+/, "")
        .trim()
        .toLowerCase();
      if (sub.includes("payload") || sub.includes("request")) {
        subMode = "payload";
      } else if (sub.includes("response") || sub.includes("output")) {
        subMode = "response";
      } else if (
        sub.includes("pars") ||
        sub.includes("transform") ||
        sub.includes("map")
      ) {
        subMode = "parsing";
      } else if (
        sub.includes("display") ||
        sub.includes("ui") ||
        sub.includes("render") ||
        sub.includes("state")
      ) {
        subMode = "displays";
      } else if (sub.includes("error") || sub.includes("fail")) {
        subMode = "errors";
      } else if (sub.includes("recover") || sub.includes("retry")) {
        subMode = "recovery";
      } else if (sub.includes("snippet")) {
        subMode = "snippet";
      } else {
        subMode = "meta";
      }
      continue;
    }

    if (sectionMode === "overview") {
      if (trimmed) overviewLines.push(trimmed);
      continue;
    }

    if (sectionMode === "flows") {
      const bullet = parseBulletText(trimmed) ?? trimmed;
      if (!bullet) continue;
      // Match: source -> target : label [kind]
      // Or:    source -> target (label)
      const flowMatch = bullet.match(
        /^([A-Za-z0-9_.-]+)\s*->\s*([A-Za-z0-9_.-]+)\s*(?:[:|]\s*([^[\]]+?))?\s*(?:\[([^\]]+)\])?$/,
      );
      if (flowMatch) {
        const source = flowMatch[1].trim();
        const target = flowMatch[2].trim();
        const label = (flowMatch[3] ?? "").trim();
        const kind = normalizeEdgeKind(flowMatch[4], label);
        edges.push({
          id: `e_${source}_${target}_${edges.length}`,
          source,
          target,
          label: label || (kind === "error" ? "Error" : "Next"),
          kind,
          lineNumber: lineNum,
        });
      } else if (trimmed.length > 0 && !trimmed.startsWith(">")) {
        diagnostics.push({
          severity: "warning",
          message: `Unrecognized flow syntax: "${trimmed}". Expected "source -> target : label [kind]".`,
          lineNumber: lineNum,
        });
      }
      continue;
    }

    if (sectionMode === "node" && currentNode) {
      if (!trimmed) continue;

      if (subMode === "meta") {
        const kv = trimmed.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
        if (kv) {
          const key = kv[1].toLowerCase();
          const val = kv[2].trim();
          if (key === "type") currentNode.type = normalizeNodeType(val);
          else if (key === "title" || key === "label") currentNode.title = val;
          else if (key === "summary" || key === "description")
            currentNode.summary = val;
          else if (key === "filepath") currentNode.filePath = val;
          else if (key === "trigger") currentNode.trigger = val;
          else if (key === "method") currentNode.method = val.toUpperCase();
          else if (key === "endpoint" || key === "url" || key === "path") {
            const methodInUrl = val.match(
              /^(GET|POST|PUT|PATCH|DELETE)\s+(.+)$/i,
            );
            if (methodInUrl) {
              currentNode.method = methodInUrl[1].toUpperCase();
              currentNode.endpoint = methodInUrl[2].trim();
            } else {
              currentNode.endpoint = val;
            }
          } else if (key === "auth" || key === "headers")
            currentNode.auth = val;
          else if (key === "recovery" || key === "action")
            currentNode.recovery = val;
          continue;
        }
        // Fallback prose summary if not a key-value pair
        if (!trimmed.startsWith("-") && !trimmed.startsWith("*")) {
          currentNode.summary = currentNode.summary
            ? `${currentNode.summary} ${trimmed}`
            : trimmed;
        }
      } else if (subMode === "parsing") {
        const item = parseBulletText(trimmed) ?? trimmed;
        currentNode.parsingRules.push(item);
      } else if (subMode === "displays") {
        const item = parseBulletText(trimmed) ?? trimmed;
        currentNode.displayRules.push(item);
      } else if (subMode === "errors") {
        const item = parseBulletText(trimmed) ?? trimmed;
        currentNode.errorCases.push(parseErrorLine(item));
      } else if (subMode === "recovery") {
        const item = parseBulletText(trimmed) ?? trimmed;
        currentNode.recovery = currentNode.recovery
          ? `${currentNode.recovery} · ${item}`
          : item;
      }
    }
  }

  commitCurrentNode();
  metadata.overview = overviewLines.join(" ").trim();

  // Auto-link any errorCases that specify targetNodeId if not already explicitly wired in ## Flows
  const existingEdgeKeys = new Set(
    edges.map((e) => `${e.source}->${e.target}`),
  );

  for (const node of nodes) {
    for (const errCase of node.errorCases) {
      if (errCase.targetNodeId) {
        const edgeKey = `${node.id}->${errCase.targetNodeId}`;
        if (!existingEdgeKeys.has(edgeKey)) {
          edges.push({
            id: `e_${node.id}_${errCase.targetNodeId}_auto_${edges.length}`,
            source: node.id,
            target: errCase.targetNodeId,
            label: `${errCase.statusCode} ${errCase.code}`.trim(),
            kind: "error",
            lineNumber: node.lineNumber,
          });
          existingEdgeKeys.add(edgeKey);
        }
      }
    }
  }

  // Validate edges & node completeness
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const connectedIds = new Set<string>();

  for (const edge of edges) {
    connectedIds.add(edge.source);
    connectedIds.add(edge.target);
    if (!nodeMap.has(edge.source)) {
      diagnostics.push({
        severity: "error",
        message: `Flow references unknown source node "${edge.source}".`,
        lineNumber: edge.lineNumber,
      });
    }
    if (!nodeMap.has(edge.target)) {
      diagnostics.push({
        severity: "error",
        message: `Flow references unknown target node "${edge.target}".`,
        lineNumber: edge.lineNumber,
      });
    }
  }

  for (const node of nodes) {
    if (nodes.length > 1 && !connectedIds.has(node.id)) {
      diagnostics.push({
        severity: "warning",
        message: `Node "${node.id}" is disconnected from the workflow graph.`,
        lineNumber: node.lineNumber,
        nodeId: node.id,
      });
    }
    if (node.type === "endpoint" && !node.endpoint) {
      diagnostics.push({
        severity: "warning",
        message: `Endpoint node "${node.id}" is missing an "endpoint:" path.`,
        lineNumber: node.lineNumber,
        nodeId: node.id,
      });
    }
    if (
      node.type === "endpoint" &&
      node.errorCases.length === 0 &&
      !edges.some((e) => e.source === node.id && e.kind === "error")
    ) {
      diagnostics.push({
        severity: "warning",
        message: `Endpoint "${node.id}" has no documented error states (4xx/5xx).`,
        lineNumber: node.lineNumber,
        nodeId: node.id,
      });
    }
  }

  if (nodes.length === 0) {
    diagnostics.push({
      severity: "error",
      message:
        'No nodes found. Define nodes using "## Node: node_id" headings.',
      lineNumber: 1,
    });
  }

  return {
    metadata,
    nodes,
    edges: edges.filter((e) => nodeMap.has(e.source) && nodeMap.has(e.target)),
    diagnostics,
  };
}
