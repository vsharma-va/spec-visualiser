import test from "node:test";
import assert from "node:assert/strict";
import { parseWorkflowMarkdown } from "../../parser/markdownWorkflowParser";
import {
  appendEdgeToMarkdown,
  appendNodeToMarkdown,
  buildDraftDownloadFileName,
  deleteEdgeFromMarkdown,
  deleteNodeFromMarkdown,
  generateUniqueNodeId,
  slugifyNodeId,
  updateEdgeInMarkdown,
  updateNodeDetailsInMarkdown,
} from "./markdownMutator";
import { WorkflowNodeType } from "../../types/workflow";

const SAMPLE_MD = `---
title: Wire Initiation
owner: Platform
direction: LR
---

# Overview
Sample banking workflow for unit testing.

## Node: accounts_table
type: ui
title: Accounts Table
summary: Lists active checking accounts.

### Displays
- Balance column

## Node: send_wire_api
type: endpoint
title: Send Wire API
method: POST
endpoint: /api/v2/wires
summary: Initiates a domestic wire.

### Errors
- 422 | INSUFFICIENT_FUNDS | err_funds | Balance too low

## Node: err_funds
type: error
title: Insufficient Funds
summary: Shows shortfall warning.

## Flows
- accounts_table -> send_wire_api : Submit wire [happy]
`;

test("slugifyNodeId normalizes freeform titles into snake_case ids", () => {
  assert.equal(slugifyNodeId("OFAC Screening API!"), "ofac_screening_api");
  assert.equal(slugifyNodeId("  422 / Rate-Limit  "), "422_rate_limit");
  assert.equal(slugifyNodeId(""), "");
});

test("generateUniqueNodeId avoids collisions deterministically", () => {
  const existing = ["ofac_check", "ofac_check_2"];
  assert.equal(
    generateUniqueNodeId("service", existing, "OFAC Check"),
    "ofac_check_3",
  );
  assert.equal(generateUniqueNodeId("endpoint", [], ""), "api_node");
});

test("appendNodeToMarkdown supports all valid node types and inserts before ## Flows", () => {
  const allTypes: WorkflowNodeType[] = [
    "ui",
    "endpoint",
    "parser",
    "service",
    "display",
    "error",
  ];

  let md = SAMPLE_MD;
  for (const type of allTypes) {
    const parsedBefore = parseWorkflowMarkdown(md);
    const result = appendNodeToMarkdown(
      md,
      {
        type,
        title: `Custom ${type} Node`,
        summary: `Description for ${type} step.`,
        method: type === "endpoint" ? "POST" : undefined,
        endpoint: type === "endpoint" ? `/api/v2/${type}` : undefined,
      },
      parsedBefore.nodes.map((n) => n.id),
    );
    md = result.markdown;

    // Newly added node must sit before ## Flows
    assert.ok(
      md.indexOf(`## Node: ${result.nodeId}`) < md.indexOf("## Flows"),
      `Node ${result.nodeId} should be placed before ## Flows`,
    );

    const parsedAfter = parseWorkflowMarkdown(md);
    const created = parsedAfter.nodes.find((n) => n.id === result.nodeId);
    assert.ok(created, `Expected node ${result.nodeId} to parse`);
    assert.equal(created.type, type);
    assert.equal(created.title, `Custom ${type} Node`);
    assert.equal(created.summary, `Description for ${type} step.`);
    if (type === "endpoint") {
      assert.equal(created.method, "POST");
      assert.equal(created.endpoint, "/api/v2/endpoint");
    }
  }
});

test("appendNodeToMarkdown works cleanly when ## Flows is absent", () => {
  const noFlows = `## Node: start\ntype: ui\ntitle: Start\n`;
  const { markdown, nodeId } = appendNodeToMarkdown(
    noFlows,
    {
      type: "service",
      title: "Fraud Engine",
      summary: "Checks velocity limits.",
    },
    ["start"],
  );
  const parsed = parseWorkflowMarkdown(markdown);
  assert.equal(parsed.nodes.length, 2);
  assert.equal(parsed.nodes[1].id, nodeId);
  assert.equal(parsed.nodes[1].summary, "Checks velocity limits.");
});

test("appendEdgeToMarkdown adds edges under ## Flows and round-trips through parser", () => {
  const { markdown } = appendEdgeToMarkdown(SAMPLE_MD, {
    source: "send_wire_api",
    target: "accounts_table",
    label: "Refreshes balance",
    kind: "success",
  });

  const parsed = parseWorkflowMarkdown(markdown);
  const created = parsed.edges.find(
    (e) => e.source === "send_wire_api" && e.target === "accounts_table",
  );
  assert.ok(created);
  assert.equal(created.label, "Refreshes balance");
  assert.equal(created.kind, "success");
});

test("appendEdgeToMarkdown creates ## Flows section if missing", () => {
  const base = `## Node: a\ntype: ui\ntitle: A\n\n## Node: b\ntype: display\ntitle: B\n`;
  const { markdown } = appendEdgeToMarkdown(base, {
    source: "a",
    target: "b",
    label: "Navigates",
    kind: "happy",
  });
  assert.ok(markdown.includes("## Flows"));
  const parsed = parseWorkflowMarkdown(markdown);
  assert.equal(parsed.edges.length, 1);
  assert.equal(parsed.edges[0].source, "a");
  assert.equal(parsed.edges[0].target, "b");
});

test("updateNodeDetailsInMarkdown updates description & title without altering subsections or flows", () => {
  const updated = updateNodeDetailsInMarkdown(SAMPLE_MD, "send_wire_api", {
    title: "Initiate Fedwire API",
    summary: "Validates limits, checks OFAC, and books the wire ledger hold.",
    method: "PUT",
    endpoint: "/api/v3/wires/fedwire",
  });

  // Original string must remain untouched (immutability)
  assert.ok(SAMPLE_MD.includes("title: Send Wire API"));
  assert.ok(SAMPLE_MD.includes("endpoint: /api/v2/wires"));

  const parsed = parseWorkflowMarkdown(updated);
  const node = parsed.nodes.find((n) => n.id === "send_wire_api");
  assert.ok(node);
  assert.equal(node.title, "Initiate Fedwire API");
  assert.equal(
    node.summary,
    "Validates limits, checks OFAC, and books the wire ledger hold.",
  );
  assert.equal(node.method, "PUT");
  assert.equal(node.endpoint, "/api/v3/wires/fedwire");
  // Existing error case subsection preserved
  assert.equal(node.errorCases.length, 1);
  assert.equal(node.errorCases[0].code, "INSUFFICIENT_FUNDS");
  // Sibling nodes and flows preserved
  assert.equal(parsed.nodes.length, 3);
  assert.ok(parsed.edges.some((e) => e.source === "accounts_table"));
});

test("updateEdgeInMarkdown updates label and kind on an existing flow line", () => {
  const parsed = parseWorkflowMarkdown(SAMPLE_MD);
  const edge = parsed.edges.find(
    (e) => e.source === "accounts_table" && e.target === "send_wire_api",
  );
  assert.ok(edge);

  const updated = updateEdgeInMarkdown(SAMPLE_MD, edge, {
    label: "Dispatches async wire",
    kind: "async",
  });
  const reparsed = parseWorkflowMarkdown(updated);
  const nextEdge = reparsed.edges.find(
    (e) => e.source === "accounts_table" && e.target === "send_wire_api",
  );
  assert.ok(nextEdge);
  assert.equal(nextEdge.label, "Dispatches async wire");
  assert.equal(nextEdge.kind, "async");
});

test("buildDraftDownloadFileName appends -edited suffix cleanly", () => {
  assert.equal(
    buildDraftDownloadFileName("wire-transfer-workflow.md"),
    "wire-transfer-workflow-edited.md",
  );
  assert.equal(
    buildDraftDownloadFileName("wire-transfer-workflow-edited.md"),
    "wire-transfer-workflow-edited.md",
  );
});

test("appendNodeToMarkdown serializes all metadata fields and subsections and round-trips", () => {
  const { markdown, nodeId } = appendNodeToMarkdown(
    SAMPLE_MD,
    {
      type: "endpoint",
      title: "Create Dispute API",
      summary: "Files a chargeback dispute with supporting docs.",
      customId: "create_dispute_api",
      filePath: "services/DisputesClient",
      trigger: "User clicks File Dispute on transaction row",
      method: "POST",
      endpoint: "/api/v2/disputes",
      auth: "Bearer JWT + Idempotency-Key",
      recovery: "Keep draft locally and offer retry",
      payload: '{\n  "txnId": "txn_123"\n}',
      payloadLanguage: "json",
      response: '{\n  "disputeId": "dsp_99"\n}',
      responseLanguage: "json",
      parsingRules: ["disputeId -> row.disputeRef"],
      displayRules: ["Show pending badge on row"],
      errorCases: [
        {
          statusCode: "409",
          code: "ALREADY_DISPUTED",
          targetNodeId: "err_funds",
          description: "Dispute already exists for transaction",
          recoveryAction: "Link to existing case",
        },
      ],
      snippet: "export async function fileDispute(id: string) {}",
      snippetLanguage: "typescript",
    },
    ["accounts_table", "send_wire_api", "err_funds"],
  );

  const parsed = parseWorkflowMarkdown(markdown);
  const node = parsed.nodes.find((n) => n.id === nodeId);
  assert.ok(node);
  assert.equal(node.filePath, "services/DisputesClient");
  assert.equal(node.trigger, "User clicks File Dispute on transaction row");
  assert.equal(node.method, "POST");
  assert.equal(node.endpoint, "/api/v2/disputes");
  assert.equal(node.auth, "Bearer JWT + Idempotency-Key");
  assert.equal(node.recovery, "Keep draft locally and offer retry");
  assert.equal(node.payload, '{\n  "txnId": "txn_123"\n}');
  assert.equal(node.payloadLanguage, "json");
  assert.equal(node.response, '{\n  "disputeId": "dsp_99"\n}');
  assert.equal(node.parsingRules.length, 1);
  assert.equal(node.displayRules.length, 1);
  assert.equal(node.errorCases.length, 1);
  assert.equal(node.errorCases[0].code, "ALREADY_DISPUTED");
  assert.equal(node.errorCases[0].targetNodeId, "err_funds");
  assert.equal(node.errorCases[0].recoveryAction, "Link to existing case");
  assert.equal(node.snippet, "export async function fileDispute(id: string) {}");
  assert.equal(node.snippetLanguage, "typescript");
});

test("deleteNodeFromMarkdown removes node, connected flows, and clears dangling error targets", () => {
  const { markdown, removedEdgesCount } = deleteNodeFromMarkdown(
    SAMPLE_MD,
    "err_funds",
  );
  const parsed = parseWorkflowMarkdown(markdown);
  assert.equal(parsed.nodes.some((n) => n.id === "err_funds"), false);
  assert.equal(parsed.nodes.length, 2);
  assert.equal(removedEdgesCount, 0);
  // Error case stays documented on send_wire_api but no longer references deleted node
  const apiNode = parsed.nodes.find((n) => n.id === "send_wire_api");
  assert.ok(apiNode);
  assert.equal(apiNode.errorCases.length, 1);
  assert.equal(apiNode.errorCases[0].code, "INSUFFICIENT_FUNDS");
  assert.equal(apiNode.errorCases[0].targetNodeId, undefined);
  assert.equal(
    parsed.edges.some((e) => e.target === "err_funds"),
    false,
  );
  assert.equal(
    parsed.diagnostics.filter((d) => d.severity === "error").length,
    0,
  );

  // Deleting a node with explicit ## Flows edge removes the edge too
  const deletedApi = deleteNodeFromMarkdown(SAMPLE_MD, "send_wire_api");
  assert.equal(deletedApi.removedEdgesCount, 1);
  const parsedAfterApi = parseWorkflowMarkdown(deletedApi.markdown);
  assert.equal(
    parsedAfterApi.edges.some((e) => e.target === "send_wire_api"),
    false,
  );
});

test("deleteEdgeFromMarkdown removes explicit flow lines and clears auto-linked error edges", () => {
  const parsed = parseWorkflowMarkdown(SAMPLE_MD);
  const happyEdge = parsed.edges.find(
    (e) => e.source === "accounts_table" && e.target === "send_wire_api",
  );
  assert.ok(happyEdge);

  const afterHappy = deleteEdgeFromMarkdown(SAMPLE_MD, happyEdge);
  const reparsedHappy = parseWorkflowMarkdown(afterHappy);
  assert.equal(
    reparsedHappy.edges.some(
      (e) => e.source === "accounts_table" && e.target === "send_wire_api",
    ),
    false,
  );

  // Deleting auto-linked error edge clears targetNodeId so it does not reappear
  const autoErrEdge = parsed.edges.find(
    (e) => e.source === "send_wire_api" && e.target === "err_funds",
  );
  assert.ok(autoErrEdge);
  const afterAuto = deleteEdgeFromMarkdown(SAMPLE_MD, autoErrEdge);
  const reparsedAuto = parseWorkflowMarkdown(afterAuto);
  assert.equal(
    reparsedAuto.edges.some(
      (e) => e.source === "send_wire_api" && e.target === "err_funds",
    ),
    false,
  );
  // Both nodes remain intact
  assert.equal(reparsedAuto.nodes.length, 3);
});

test("updateNodeDetailsInMarkdown updates trigger, auth, recovery, and filePath", () => {
  const updated = updateNodeDetailsInMarkdown(SAMPLE_MD, "send_wire_api", {
    filePath: "api/wires.ts",
    trigger: "Click Confirm Wire",
    auth: "mTLS + Bearer JWT",
    recovery: "Poll status endpoint",
  });
  const parsed = parseWorkflowMarkdown(updated);
  const node = parsed.nodes.find((n) => n.id === "send_wire_api");
  assert.ok(node);
  assert.equal(node.filePath, "api/wires.ts");
  assert.equal(node.trigger, "Click Confirm Wire");
  assert.equal(node.auth, "mTLS + Bearer JWT");
  assert.equal(node.recovery, "Poll status endpoint");
});

test("updateNodeDetailsInMarkdown adds metadata and all subsections left empty at creation time", () => {
  // Start by creating a bare node with only type and title
  const { markdown: withBareNode, nodeId } = appendNodeToMarkdown(
    SAMPLE_MD,
    {
      type: "service",
      title: "Risk Check",
      summary: "",
    },
    ["accounts_table", "send_wire_api", "err_funds"],
  );

  const enriched = updateNodeDetailsInMarkdown(withBareNode, nodeId, {
    type: "endpoint",
    title: "Risk Check API",
    summary: "Scores transfer risk before settlement.",
    filePath: "services/RiskClient",
    trigger: "Invoked after wire form validation",
    method: "POST",
    endpoint: "/api/v2/risk/score",
    auth: "Bearer JWT + mTLS",
    recovery: "Route to manual review on timeout",
    payload: '{\n  "amountCents": 50000\n}',
    payloadLanguage: "json",
    response: '{\n  "score": 12,\n  "decision": "ALLOW"\n}',
    responseLanguage: "json",
    parsingRules: ["decision -> wire.riskDecision"],
    displayRules: ["Show risk badge in confirmation modal"],
    errorCases: [
      {
        statusCode: "403",
        code: "RISK_BLOCKED",
        targetNodeId: "err_funds",
        description: "Transfer exceeded risk threshold",
        recoveryAction: "Escalate to compliance",
      },
    ],
    snippet: "export async function checkRisk() {}",
    snippetLanguage: "typescript",
  });

  const parsed = parseWorkflowMarkdown(enriched);
  const node = parsed.nodes.find((n) => n.id === nodeId);
  assert.ok(node);
  assert.equal(node.type, "endpoint");
  assert.equal(node.title, "Risk Check API");
  assert.equal(node.summary, "Scores transfer risk before settlement.");
  assert.equal(node.filePath, "services/RiskClient");
  assert.equal(node.trigger, "Invoked after wire form validation");
  assert.equal(node.method, "POST");
  assert.equal(node.endpoint, "/api/v2/risk/score");
  assert.equal(node.auth, "Bearer JWT + mTLS");
  assert.equal(node.recovery, "Route to manual review on timeout");
  assert.equal(node.payload, '{\n  "amountCents": 50000\n}');
  assert.equal(node.response, '{\n  "score": 12,\n  "decision": "ALLOW"\n}');
  assert.deepEqual(node.parsingRules, ["decision -> wire.riskDecision"]);
  assert.deepEqual(node.displayRules, ["Show risk badge in confirmation modal"]);
  assert.equal(node.errorCases.length, 1);
  assert.equal(node.errorCases[0].code, "RISK_BLOCKED");
  assert.equal(node.errorCases[0].targetNodeId, "err_funds");
  assert.equal(node.snippet, "export async function checkRisk() {}");
  assert.equal(node.snippetLanguage, "typescript");

  // Sibling nodes & ## Flows stay intact
  assert.equal(parsed.nodes.length, 4);
  assert.ok(
    parsed.edges.some(
      (e) => e.source === "accounts_table" && e.target === "send_wire_api",
    ),
  );
  // Error case auto-links cleanly
  assert.ok(
    parsed.edges.some((e) => e.source === nodeId && e.target === "err_funds"),
  );
});

test("updateNodeDetailsInMarkdown clears subsections set to empty and keeps custom subsections", () => {
  const customMd = `## Node: custom_step
type: service
title: Custom Step

### Notes
Keep this custom subsection verbatim.

### Payload
\`\`\`json
{"old": true}
\`\`\`

## Flows
`;

  const updated = updateNodeDetailsInMarkdown(customMd, "custom_step", {
    payload: "",
    displayRules: ["Display status banner"],
  });

  assert.ok(updated.includes("### Notes"));
  assert.ok(updated.includes("Keep this custom subsection verbatim."));
  assert.equal(updated.includes("### Payload"), false);
  assert.ok(updated.includes("### Displays"));
  const parsed = parseWorkflowMarkdown(updated);
  assert.equal(parsed.nodes[0].payload, undefined);
  assert.deepEqual(parsed.nodes[0].displayRules, ["Display status banner"]);
});

