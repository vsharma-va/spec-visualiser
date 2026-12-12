export interface BankingPreset {
  id: string;
  fileName: string;
  name: string;
  domain: string;
  markdown: string;
}

export const BANKING_PRESETS: BankingPreset[] = [
  {
    id: "wire-transfer",
    fileName: "wire-transfer-workflow.md",
    name: "Wire & ACH Transfer Initiation",
    domain: "Commercial Banking",
    markdown: `---
title: Domestic Wire & ACH Initiation
jira: NH-250075
owner: Vaibhav Sharma
direction: LR
---

# Overview
Architecture specification generated from product discovery interview. Defines how the Operating Accounts Table initiates a wire request, validates limits and sanctions, parses settlement receipts, updates the Transfers Ledger, and handles all failure states.

## Node: accounts_table
type: ui
title: Operating Accounts Table
filePath: components/AccountsTable
trigger: Row action "Send Wire" opens transfer modal with pre-selected sourceAccountId
summary: Displays verified checking & treasury accounts with real-time available balances and daily Fedwire caps.

### Displays
- Column: Account Name + Masked Number (****4821)
- Column: Available Balance (tabular-nums USD) & Pending Holds
- Action Guard: Disable "Send Wire" when status is FROZEN or KYC_RESTRICTED
- Empty State: Show "Link Funding Account" prompt if zero active accounts

## Node: initiate_wire_api
type: endpoint
title: Initiate Wire Endpoint
method: POST
endpoint: /api/v2/wires/initiate
auth: Bearer JWT + Idempotency-Key + X-Step-Up-MFA
summary: Validates balance sufficiency, runs synchronous OFAC screening, reserves funds, and submits wire instruction.

### Payload
\`\`\`json
{
  "sourceAccountId": "acct_9821_chk",
  "beneficiaryId": "ben_4410_dom",
  "amountCents": 2500000,
  "currency": "USD",
  "rail": "FEDWIRE",
  "purposeCode": "VENDOR_SETTLEMENT",
  "idempotencyKey": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d"
}
\`\`\`

### Response
\`\`\`json
{
  "wireId": "wire_773910",
  "status": "PENDING_SETTLEMENT",
  "fedReference": "20261211-FED-00912",
  "debitedTotalCents": 2502500,
  "feeCents": 2500,
  "availableBalanceAfterCents": 14820500,
  "estimatedSettlementAt": "2026-12-11T17:00:00Z"
}
\`\`\`

### Errors
- 422 | INSUFFICIENT_FUNDS | err_insufficient_funds | Available balance is lower than wire principal + $25.00 wire fee
- 403 | COMPLIANCE_HOLD | err_compliance_hold | Beneficiary matched OFAC / AML screening rule
- 409 | DUPLICATE_IDEMPOTENCY | err_duplicate_wire | Identical idempotencyKey already processed within 24 hours
- 504 | CORE_LEDGER_TIMEOUT | err_gateway_timeout | Core ledger switch exceeded 8000ms SLA timeout

## Node: parse_wire_receipt
type: parser
title: Parse Wire Receipt
summary: Maps API settlement receipt into client ledger row schema and optimistic account balance delta.

### Parsing
- wireId -> transferRow.id
- status ("PENDING_SETTLEMENT") -> badgeLabel: "Processing Fedwire"
- debitedTotalCents -> formatUSD(debitedTotalCents / 100)
- availableBalanceAfterCents -> updateAccountBalance(sourceAccountId)
- estimatedSettlementAt -> formatLocalDateTime(userTimezone)

## Node: transfers_ledger_table
type: display
title: Transfers Ledger Table
summary: Updates the UI table and account summary strip immediately after receipt parsing.

### Displays
- Prepend new row to Transfers Ledger Table at index 0
- Show Fed Reference (20261211-FED-00912) with copy-to-clipboard button
- Decrement source account Available Balance in Operating Accounts Table
- Display non-blocking confirmation banner with download receipt link

## Node: err_insufficient_funds
type: error
title: 422 Insufficient Funds
summary: Blocks submission when available balance cannot cover principal plus Fedwire fee.

### Displays
- Inline alert inside Transfer Modal showing exact shortfall amount
- Keep entered amount and beneficiary intact so user can edit
- Offer 1-click "Switch to ACH Next-Day ($0 fee)" fallback action

## Node: err_compliance_hold
type: error
title: 403 AML / OFAC Hold
summary: Freezes wire instruction and routes case to Compliance Review Queue.

### Displays
- Replace modal form with Compliance Case Confirmation (Case ID + SLA)
- Disable retry for the flagged beneficiary until cleared
- Provide direct link to Compliance Message Center

## Node: err_duplicate_wire
type: error
title: 409 Duplicate Submission
summary: Prevents double-debit when user double-clicks or retries with same idempotency key.

### Displays
- Fetch original wire receipt by idempotencyKey and highlight existing row
- Inform user: "This wire was already submitted" with Fed Reference

## Node: err_gateway_timeout
type: error
title: 504 Core Switch Timeout
summary: Handles uncertain core ledger state without risking duplicate transfers.

### Displays
- Show "Transfer Status Pending Verification" state (never auto-retry POST)
- Trigger background poll GET /api/v2/wires/status?idempotencyKey=... every 3s

## Flows
- accounts_table -> initiate_wire_api : Submits wire payload [happy]
- initiate_wire_api -> parse_wire_receipt : 201 Created returns receipt [success]
- parse_wire_receipt -> transfers_ledger_table : Hydrates store & table UI [happy]
- initiate_wire_api -> err_insufficient_funds : 422 Insufficient Funds [error]
- initiate_wire_api -> err_compliance_hold : 403 Compliance Hold [error]
- initiate_wire_api -> err_duplicate_wire : 409 Duplicate Key [error]
- initiate_wire_api -> err_gateway_timeout : 504 Switch Timeout [error]
`,
  },
  {
    id: "ledger-dispute",
    fileName: "ledger-dispute-workflow.md",
    name: "Transaction Ledger & Dispute Filing",
    domain: "Retail & Card Operations",
    markdown: `---
title: Transaction Ledger & Card Dispute Filing
domain: Retail Banking · Disputes & Reg E
jira: NH-268531
feature: DISP-118
owner: Cardholder Experience Team
direction: LR
---

# Overview
Defines the end-to-end architecture for loading settled card transactions into the Ledger Table, opening a Regulation E dispute claim, parsing the provisional credit decision, and handling eligibility or MFA errors.

## Node: transactions_table
type: ui
title: Card Transactions Table
trigger: User filters date range or clicks "Dispute Charge" on a settled row
summary: Paginated ledger table displaying posted and pending debit/credit card authorizations.

### Displays
- Columns: Posted Date, Merchant Name, MCC Category, Status, Amount (tabular-nums)
- Row Guard: "Dispute Charge" disabled while transaction status is PENDING_AUTH
- Pagination: Cursor-based "Load Next 50" footer control

## Node: fetch_transactions_api
type: endpoint
title: Fetch Ledger Transactions
method: GET
endpoint: /api/v2/accounts/:accountId/transactions
auth: Bearer JWT (scope: ledger:read)
summary: Fetches cursor-paginated settled & pending transactions filtered by date window and merchant search.

### Payload
\`\`\`json
{
  "accountId": "acct_4401_dda",
  "fromDate": "2026-11-01",
  "toDate": "2026-12-11",
  "cursor": "cur_01J9X8K2",
  "limit": 50
}
\`\`\`

### Response
\`\`\`json
{
  "items": [
    {
      "txnId": "txn_884102",
      "postedAt": "2026-12-09T14:22:10Z",
      "merchantName": "METRO TRANSIT CO",
      "amountCents": -4850,
      "status": "POSTED",
      "disputeEligible": true
    }
  ],
  "nextCursor": "cur_01J9X8M9"
}
\`\`\`

### Errors
- 401 | SESSION_EXPIRED | err_session_expired | Access token expired or revoked

## Node: normalize_ledger_rows
type: parser
title: Normalize Ledger Entries
summary: Converts signed integer cents and ISO timestamps into displayable ledger row models.

### Parsing
- amountCents (< 0) -> debitFormatted ("-$48.50"), debitTone
- postedAt -> formatShortDate("Dec 09, 2026")
- disputeEligible === false -> tooltipReason ("Dispute window > 60 days")

## Node: submit_dispute_api
type: endpoint
title: Submit Reg-E Dispute
method: POST
endpoint: /api/v2/disputes
auth: Bearer JWT + Step-Up WebAuthn / OTP Header
summary: Creates a formal dispute case and evaluates instant provisional credit eligibility.

### Payload
\`\`\`json
{
  "transactionId": "txn_884102",
  "reasonCode": "UNAUTHORIZED_CARD_NOT_PRESENT",
  "cardInPossession": true,
  "statementText": "Did not authorize online purchase"
}
\`\`\`

### Response
\`\`\`json
{
  "disputeId": "dsp_55019",
  "caseStatus": "UNDER_INVESTIGATION",
  "provisionalCreditGranted": true,
  "provisionalAmountCents": 4850,
  "slaResolutionDate": "2026-12-24"
}
\`\`\`

### Errors
- 401 | STEP_UP_MFA_REQUIRED | err_mfa_required | Filing a dispute requires fresh 2FA verification
- 409 | ALREADY_DISPUTED | err_already_disputed | An open or resolved dispute already exists for txnId
- 422 | WINDOW_EXPIRED | err_dispute_window | Transaction is older than 60-day Regulation E filing limit

## Node: parse_dispute_outcome
type: parser
title: Parse Dispute Outcome
summary: Updates transaction badge and appends provisional credit entry when granted.

### Parsing
- disputeId -> txnRow.activeDisputeId
- caseStatus -> rowStatusLabel ("Dispute Open")
- provisionalCreditGranted -> inject synthetic credit row "+$48.50 Provisional Credit"

## Node: dispute_confirmation_view
type: display
title: Ledger & Case Banner
summary: Renders updated dispute status inside the Transactions Table and opens case tracker drawer.

### Displays
- Row updates to show "Dispute #dsp_55019" link
- Banner confirms provisional credit amount and December 24 resolution SLA

## Node: err_session_expired
type: error
title: 401 Re-Authenticate
summary: Prompts silent token refresh or redirects to SSO login while preserving table filters.

### Displays
- Save current date range & cursor to sessionStorage
- Display Re-Login modal without clearing background table

## Node: err_mfa_required
type: error
title: 401 Step-Up MFA Challenge
summary: Opens OTP / Passkey challenge modal and replays the exact POST /api/v2/disputes request on success.

### Displays
- Render 6-digit OTP / Passkey verification prompt
- Auto-resubmit queued dispute payload upon X-Step-Up-Token issuance

## Node: err_already_disputed
type: error
title: 409 Existing Dispute Case
summary: Prevents duplicate case creation and routes user to the existing dispute timeline.

### Displays
- Show warning notice with link: "View Existing Case"

## Node: err_dispute_window
type: error
title: 422 Filing Window Expired
summary: Explains 60-day cutoff and offers specialist callback escalation.

### Displays
- Show eligibility explanation and "Request Specialist Review" form

## Flows
- transactions_table -> fetch_transactions_api : Requests page with filters [happy]
- fetch_transactions_api -> normalize_ledger_rows : 200 OK returns items [success]
- normalize_ledger_rows -> transactions_table : Renders ledger rows [happy]
- transactions_table -> submit_dispute_api : Clicks Dispute Charge [happy]
- submit_dispute_api -> parse_dispute_outcome : 201 Created returns case [success]
- parse_dispute_outcome -> dispute_confirmation_view : Updates row & credit strip [happy]
- fetch_transactions_api -> err_session_expired : 401 Token Expired [error]
- submit_dispute_api -> err_mfa_required : 401 MFA Challenge [error]
- submit_dispute_api -> err_already_disputed : 409 Duplicate Case [error]
- submit_dispute_api -> err_dispute_window : 422 >60 Days [error]
`,
  },
  {
    id: "card-controls",
    fileName: "card-controls-workflow.md",
    name: "Virtual Card Freeze & Spend Controls",
    domain: "Commercial Cards",
    markdown: `---
title: Virtual Card Freeze & Spend Controls
domain: Commercial Cards · Issuing
feature: CARD-312
owner: Issuing Platform Pod
direction: LR
---

# Overview
Architecture flow for toggling card freeze state and updating monthly spend velocity limits from the Cards Management Table, syncing with the external card processor, and reverting optimistic state on failure.

## Node: cards_table
type: ui
title: Corporate Cards Table
trigger: Admin toggles "Freeze Card" switch or edits Monthly Spend Cap
summary: Lists issued physical and virtual cards with holder name, last 4 digits, utilization bar, and freeze toggle.

### Displays
- Columns: Cardholder, Card Last 4, Monthly Spend / Cap (tabular-nums), Status
- Optimistic UI: Disable toggle spinner while PATCH request is in flight

## Node: patch_card_controls_api
type: endpoint
title: Update Card Controls
method: PATCH
endpoint: /api/v2/cards/:cardId/controls
auth: Bearer JWT (role: TREASURY_ADMIN)
summary: Persists new freeze status and spend cap, then synchronously pushes rule update to processor.

### Payload
\`\`\`json
{
  "cardId": "card_99021",
  "freeze": true,
  "monthlyLimitCents": 500000,
  "allowInternational": false
}
\`\`\`

### Response
\`\`\`json
{
  "cardId": "card_99021",
  "status": "FROZEN",
  "monthlyLimitCents": 500000,
  "processorSyncedAt": "2026-12-11T19:45:02Z"
}
\`\`\`

### Errors
- 423 | CARD_PERMANENTLY_CLOSED | err_card_closed | Closed cards cannot be unfrozen or modified
- 429 | PROCESSOR_RATE_LIMIT | err_rate_limit | Issuing processor throttled burst control updates
- 502 | PROCESSOR_SYNC_FAILED | err_processor_sync | Processor declined state transition; local state rolled back

## Node: parse_card_state
type: parser
title: Parse Card Control State
summary: Validates processor timestamp and transforms enum status into table row state.

### Parsing
- status ("FROZEN") -> rowState: frozen, toggleChecked: true
- monthlyLimitCents -> formatLimit("$5,000.00 / mo")
- processorSyncedAt -> "Synced just now"

## Node: cards_table_updated
type: display
title: Cards Table Updated
summary: Confirms synchronized processor state in the Corporate Cards Table.

### Displays
- Update row status text to "Frozen · Synced"
- Emit audit trail entry in Card Activity drawer

## Node: err_card_closed
type: error
title: 423 Card Permanently Closed
summary: Reverts toggle and locks control inputs permanently for terminated cards.

### Displays
- Revert toggle switch immediately
- Display banner: "Card ****9021 is permanently closed. Issue a new card instead."

## Node: err_rate_limit
type: error
title: 429 Processor Throttled
summary: Applies exponential backoff notice when admin bulk-toggles multiple cards.

### Displays
- Revert switch to previous state
- Show cooldown timer ("Retry available in 5s")

## Node: err_processor_sync
type: error
title: 502 Processor Sync Error
summary: Guarantees UI never displays a false frozen state if processor rejected the update.

### Displays
- Rollback optimistic row state to ACTIVE
- Show explicit error banner with "Retry Control Update" button

## Flows
- cards_table -> patch_card_controls_api : Sends control delta payload [happy]
- patch_card_controls_api -> parse_card_state : 200 OK synced with processor [success]
- parse_card_state -> cards_table_updated : Commits row state & audit log [happy]
- patch_card_controls_api -> err_card_closed : 423 Permanently Closed [error]
- patch_card_controls_api -> err_rate_limit : 429 Throttled [error]
- patch_card_controls_api -> err_processor_sync : 502 Sync Failed (Rollback) [error]
`,
  },
  {
    id: "business-insights-sso",
    fileName: "business-insights-sso-workflow.md",
    name: "Business Insights SSO & Web Components",
    domain: "Commercial Analytics",
    markdown: `---
title: Business Insights Menu, SSO-Out & Web Component Host
jira: NH-270025
domain: Commercial Banking · Analytics Workspace
feature: NH-270025
owner: Digital Banking Platform Pod
direction: LR
---

# Overview
Defines how the existing Navigation Menu loads available menu items from /menu, initiates an outbound SSO handshake when Business Insights is selected, navigates to /bussinessInsights, and mounts remote web components inside the existing WebComponentHost workspace using the returned token and bundle URLs.

## Node: navigation_menu_ui
type: ui
title: Navigation Menu
filePath: components/NavigationMenu
trigger: App shell mounts to load menu items; user clicks "Business Insights" menu item
summary: Existing sidebar navigation component that renders entitled menu items and triggers SSO-out handoff before routing.

### Displays
- Render skeleton menu slots while GET /menu is in flight
- Display menu items returned from /menu including "Business Insights"
- Show loading indicator on "Business Insights" item during SSO-out exchange

## Node: fetch_menu_api
type: endpoint
title: Fetch Navigation Menu
method: GET
endpoint: /menu
auth: Bearer JWT (session cookie or Authorization header)
summary: Returns entitled workspace menu items, route targets, and whether each item requires outbound SSO federation.

### Response
\`\`\`json
{
  "menuItems": [
    {
      "id": "accounts",
      "label": "Operating Accounts",
      "route": "/accounts",
      "requiresSsoOut": false
    },
    {
      "id": "business_insights",
      "label": "Business Insights",
      "route": "/bussinessInsights",
      "requiresSsoOut": true,
      "ssoTargetApp": "analytics_mfe_suite"
    }
  ]
}
\`\`\`

### Errors
- 401 | SESSION_EXPIRED | err_menu_unauthorized | User session is missing or expired when loading navigation menu

## Node: sso_out_api
type: endpoint
title: Initiate SSO-Out Handshake
method: POST
endpoint: /api/v2/sso/out
auth: Bearer JWT + Active Portal Session
summary: Exchanges portal identity for a short-lived analytics token and returns the remote web-component manifest and bundle URLs.

### Payload
\`\`\`json
{
  "targetApp": "analytics_mfe_suite",
  "requestedRoute": "/bussinessInsights",
  "menuItemId": "business_insights"
}
\`\`\`

### Response
\`\`\`json
{
  "ssoStatus": "AUTHENTICATED",
  "redirectRoute": "/bussinessInsights",
  "token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.scoped_insights_token",
  "tokenExpiresInSec": 900,
  "webComponents": [
    {
      "id": "cashflow_summary",
      "tagName": "insights-cashflow-summary",
      "url": "https://cdn.insights.bank.internal/mfe/v2/cashflow-summary.js",
      "integrity": "sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8w",
      "slot": "top-summary"
    },
    {
      "id": "spend_forecast_chart",
      "tagName": "insights-spend-forecast",
      "url": "https://cdn.insights.bank.internal/mfe/v2/spend-forecast.js",
      "integrity": "sha384-9ndCyUaIbzAi2FUVXJi0CjmCapSmO7SnpJef0486qhLnuZ2cdeRhO02iuK6FUUVM",
      "slot": "main-canvas"
    }
  ]
}
\`\`\`

### Errors
- 403 | SSO_ACCESS_DENIED | err_sso_denied | User lacks Business Insights entitlement or SSO assertion was rejected
- 502 | SSO_PROVIDER_UNAVAILABLE | err_sso_unavailable | Upstream identity provider or analytics federation service timed out

## Node: parse_web_components
type: parser
title: Parse Component Manifest
filePath: utils/parseWebComponentManifest
summary: Validates returned bundle URLs against the trusted CDN allowlist and prepares host props with the scoped token.

### Snippet
\`\`\`typescript
  for (const edge of filteredEdges) {
    if (visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)) {
-     dagreGraph.setEdge(edge.source, edge.target, {
-       label: edge.label,
-       labelpos: "c",
-       width: edge.label.length * 8 + 20,
-       height: 32,
-     });
+     if (visibleNodeIds.has(edge.source)) {
+       dagreGraph.setEdge(edge.source, edge.target, {
+         label: edge.labelText,
+         labelpos: "c",
+         width: edge.labelText.length * 10 + 20,
+         height: 32,
+       });
+     }
    }
  }
\`\`\`

### Parsing
- token -> authToken prop passed into WebComponentHost (kept in memory only)
- webComponents[].url -> verify HTTPS and trusted *.bank.internal origin before script injection
- webComponents[].tagName -> validate kebab-case custom element tag before mounting
- webComponents[].slot -> group widgets into top-summary and main-canvas workspace regions

## Node: business_insights_route
type: ui
title: Business Insights Route
filePath: routes/BussinessInsightsPage
trigger: Router navigates to /bussinessInsights after SSO-out succeeds
summary: Workspace route container that receives the parsed component list and token and mounts them via WebComponentHost.

### Displays
- Navigate to /bussinessInsights upon 200 OK from SSO-out
- Pass scoped token and validated webComponents manifest into WebComponentHost
- Redirect cleanly back to /menu fallback if in-memory SSO token expires or is missing on direct refresh

## Node: web_component_host
type: display
title: WebComponentHost Workspace
filePath: components/WebComponentHost
summary: Existing micro-frontend host component that loads remote script URLs, registers custom elements, and renders them in the workspace.

### Displays
- Dynamically inject module script tags for each validated bundle url
- Mount custom elements (insights-cashflow-summary, insights-spend-forecast) with token attribute/property
- Show per-widget loading shimmer until customElements.whenDefined(tagName) resolves

### Errors
- 500 | BUNDLE_FETCH_FAILED | err_component_load_failed | Remote web-component script failed to load or threw during registration

## Node: err_menu_unauthorized
type: error
title: 401 Menu Session Expired
summary: Prompts re-authentication when /menu returns 401 so navigation never renders stale entitlements.

### Displays
- Redirect to SSO login screen while preserving intended destination URL
- Clear cached menu state in memory

## Node: err_sso_denied
type: error
title: 403 Insights Access Denied
summary: Blocks navigation to /bussinessInsights when user lacks Business Insights role entitlement.

### Displays
- Stay on current route and cancel pending navigation
- Show inline modal explaining missing Business Insights entitlement and "Request Access" link

## Node: err_sso_unavailable
type: error
title: 502 SSO Handoff Failed
summary: Surfaces transient federation outage cleanly without stranding the user on an empty workspace route.

### Displays
- Abort transition to /bussinessInsights and reset menu item loading state
- Display non-blocking alert banner with "Retry Business Insights" button

## Node: err_component_load_failed
type: error
title: Remote Component Load Failed
summary: Isolates a broken remote web-component bundle inside WebComponentHost so sibling widgets still render.

### Displays
- Render inline fallback card inside the failed widget slot only
- Offer 1-click "Reload Widget" action that re-fetches the component bundle URL

## Flows
- navigation_menu_ui -> fetch_menu_api : Requests menu items on mount [happy]
- fetch_menu_api -> navigation_menu_ui : 200 OK renders menu items [success]
- navigation_menu_ui -> sso_out_api : Clicks Business Insights (SSO-out) [happy]
- sso_out_api -> parse_web_components : 200 OK returns token & URLs [success]
- parse_web_components -> business_insights_route : Navigates to /bussinessInsights [happy]
- business_insights_route -> web_component_host : Passes token & component list [happy]
- fetch_menu_api -> err_menu_unauthorized : 401 Session Expired [error]
- sso_out_api -> err_sso_denied : 403 Entitlement Denied [error]
- sso_out_api -> err_sso_unavailable : 502 Federation Timeout [error]
- web_component_host -> err_component_load_failed : Script Bundle Error [error]
`,
  },
];

export const AI_BLUEPRINT_PROMPT_TEMPLATE = `You are a Principal Banking Systems Architect. Based on the product discovery interview notes provided below, generate a structured Feature Architecture & Workflow Markdown specification (.md) so engineering teams and AI coding agents can visualize and build the feature accurately.

Follow this EXACT Markdown format:

---
title: <Feature Title>
jira: <Jira Ticket Key, e.g. NH-250075>
domain: <Banking Product Area>
feature: <Ticket or Spec ID>
owner: <Team or Pod Name>
direction: LR
---

# Overview
<2-3 sentence summary of the feature and user goal.>

## Node: <snake_case_node_id>
type: <ui | endpoint | parser | service | display | error>
title: <Concise Human Title>
filePath: <Optional component or module path, e.g. components/AccountsTable>
trigger: <Optional UI user action that initiates this node>
method: <GET | POST | PUT | PATCH | DELETE (for endpoint nodes)>
endpoint: <API route path (for endpoint nodes)>
auth: <Auth / Idempotency / MFA requirements>
summary: <1-2 sentence responsibility>

### Payload
\`\`\`json
{ "exampleField": "value" }
\`\`\`

### Response
\`\`\`json
{ "status": "SUCCESS" }
\`\`\`

### Parsing
- <sourceField> -> <mappedTargetOrTransformation>

### Displays
- <Exact UI element, column, state, or empty/loading behavior>

### Errors
- <HTTP_CODE> | <ERROR_ENUM> | <target_error_node_id> | <Condition & impact>

### Recovery
- <Optional retry, fallback, or reconciliation behavior>

## Flows
- <source_node_id> -> <target_node_id> : <Short transition label> [happy | success | error | async]

Rules:
1. Include \`jira\` in frontmatter (displayed in the workbench header) and set \`direction\` to \`LR\` or \`TB\`.
2. Every UI interaction -> API Endpoint -> Payload -> Response -> Parsing Logic -> UI Display State must be explicitly represented, with \`filePath\` included when referencing a UI component or module.
3. Every Endpoint node MUST define its 4xx/5xx error cases in \`### Errors\` and link each to a dedicated \`type: error\` node describing exact UI fallback & recovery behavior.
4. Keep node IDs lowercase snake_case and ensure every ID in \`## Flows\` matches a \`## Node: <id>\`.`;
