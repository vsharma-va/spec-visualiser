import test from "node:test";
import assert from "node:assert/strict";
import { parseWorkflowMarkdown } from "../../parser/markdownWorkflowParser";
import {
  appendEdgeToMarkdown,
  appendNodeToMarkdown,
  deleteNodeFromMarkdown,
  updateNodeDetailsInMarkdown,
} from "./markdownMutator";
import {
  computeDiffSummary,
  computeLineDiff,
  computeWorkflowDiff,
} from "./markdownDiff";

const BASE_MD = `---
title: Wire Flow
owner: Core Banking
direction: LR
---

## Node: ui_home
type: ui
title: Accounts Home
summary: Shows checking accounts.

## Node: api_send
type: endpoint
title: Send Wire
method: POST
endpoint: /api/v2/wires

## Node: err_limit
type: error
title: Limit Exceeded
summary: Daily cap hit.

## Flows
- ui_home -> api_send : Submit wire [happy]
- api_send -> err_limit : Limit hit [error]
`;

test("computeLineDiff reports unchanged when markdown is identical", () => {
  const diff = computeLineDiff(BASE_MD, BASE_MD);
  const summary = computeDiffSummary(diff);
  assert.equal(summary.hasChanges, false);
  assert.equal(summary.addedLines, 0);
  assert.equal(summary.removedLines, 0);
  assert.ok(diff.every((line) => line.type === "unchanged"));
});

test("computeLineDiff accurately tracks added and removed lines with line numbers", () => {
  const orig = "line 1\nline 2\nline 3";
  const next = "line 1\nline 2 modified\nline 3\nline 4";
  const diff = computeLineDiff(orig, next);
  const summary = computeDiffSummary(diff);

  assert.equal(summary.hasChanges, true);
  assert.equal(summary.removedLines, 1);
  assert.equal(summary.addedLines, 2);

  const removed = diff.find((d) => d.type === "removed");
  assert.equal(removed?.content, "line 2");
  assert.equal(removed?.originalLineNumber, 2);
  assert.equal(removed?.currentLineNumber, null);

  const addedContents = diff
    .filter((d) => d.type === "added")
    .map((d) => d.content);
  assert.deepEqual(addedContents, ["line 2 modified", "line 4"]);
});

test("computeWorkflowDiff identifies added nodes, modified fields, added edges, and removed nodes", () => {
  let draft = BASE_MD;
  const added = appendNodeToMarkdown(
    draft,
    {
      type: "service",
      title: "Fraud Check",
      summary: "Scores risk.",
    },
    ["ui_home", "api_send", "err_limit"],
  );
  draft = added.markdown;
  draft = appendEdgeToMarkdown(draft, {
    source: "api_send",
    target: added.nodeId,
    label: "Check fraud",
    kind: "happy",
  }).markdown;
  draft = updateNodeDetailsInMarkdown(draft, "api_send", {
    auth: "Bearer JWT",
    payload: '{"amount": 100}',
  });
  draft = deleteNodeFromMarkdown(draft, "err_limit").markdown;

  const originalWorkflow = parseWorkflowMarkdown(BASE_MD);
  const draftWorkflow = parseWorkflowMarkdown(draft);
  const wfDiff = computeWorkflowDiff(originalWorkflow, draftWorkflow);

  assert.equal(wfDiff.hasChanges, true);
  assert.equal(wfDiff.addedNodeIds.has(added.nodeId), true);
  assert.equal(wfDiff.modifiedNodeIds.has("api_send"), true);
  assert.equal(wfDiff.removedNodeIds.has("err_limit"), true);

  const apiChanged = wfDiff.changedNodeFields.get("api_send");
  assert.ok(apiChanged);
  assert.equal(apiChanged.has("auth"), true);
  assert.equal(apiChanged.has("payload"), true);
  assert.equal(apiChanged.has("title"), false);

  assert.equal(wfDiff.addedEdgeKeys.has(`api_send->${added.nodeId}`), true);
  assert.equal(
    wfDiff.removedEdges.some(
      (e) => e.source === "api_send" && e.target === "err_limit",
    ),
    true,
  );
  // Existing unchanged edge must NOT be falsely flagged
  assert.equal(wfDiff.addedEdgeKeys.has("ui_home->api_send"), false);
  assert.equal(wfDiff.modifiedEdgeKeys.has("ui_home->api_send"), false);
});
