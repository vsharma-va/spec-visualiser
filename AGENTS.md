Think of this app like a LEGO factory:
You put Markdown text in on the left.
A Translator reads the text and turns it into structured LEGO bricks (nodes and arrows).
A Seat Planner arranges those bricks neatly on a whiteboard so nothing overlaps.
React draws the boxes, arrows, editor, and side panel on your screen.
Here is every single file in the project, explained simply with examples of how it works and what you'd edit if you want to change something.
1. The App Shell & Styling
index.html & metadata.json
What it does: The front door of the website. It sets the browser tab title (LedgerFlow Spec) and loads three Google Fonts (Plus Jakarta Sans for headings, DM Sans for normal text, and JetBrains Mono for code/endpoints).
Change this when: You want to rename the app tab title or load a different font.
src/main.tsx
What it does: The ignition key. It finds <div id="root"></div> in index.html and starts App.tsx inside it. You almost never need to touch this file.
src/index.css
What it does: The paint and typography rules. It imports Tailwind CSS and React Flow's built-in stylesheet (@xyflow/react/dist/style.css), sets up the --font-display, --font-sans, and --font-mono variables, and styles the zoom controls and minimap so they look clean.
Change this when: You want to change the page background color (#f8fafc) or tweak React Flow's zoom buttons/minimap borders.
2. src/types/workflow.ts — The "Shape" of Every Data Piece
ELI5: Before building with LEGOs, you decide what shapes exist: "A Node brick always has a title, a type, and maybe a payload. An Arrow brick always has a source and a target." TypeScript uses this file to make sure no file accidentally misspells a field name.
Key shapes inside:
WorkflowNodeType: Can only be one of 'ui' | 'endpoint' | 'parser' | 'service' | 'display' | 'error'.
EdgeKind: Arrow types ('happy' | 'success' | 'error' | 'async').
WorkflowNodeSpec: Everything one box knows—its id, title, method (POST), endpoint (/api/v2/wires/initiate), payload, response, parsingRules, displayRules, and errorCases.
ParseDiagnostic: A warning or error message with a lineNumber (e.g., "Line 85: Flow references unknown node").
Example: If you later want every node to track a new field like latencyMs or ownerTeam, you add latencyMs?: string; to WorkflowNodeSpec right here first!
3. src/data/bankingPresets.ts — Starter Examples & AI Prompt
ELI5: This is the "toy box" that gives the app 3 ready-made banking blueprints on first load, plus the instruction sheet (AI_BLUEPRINT_PROMPT_TEMPLATE) you hand to an AI after a product interview.
What's inside:
BANKING_PRESETS: An array of 3 objects (wire-transfer, ledger-dispute, card-controls), each containing id, fileName, name, domain, and the full markdown string.
AI_BLUEPRINT_PROMPT_TEMPLATE: The exact prompt text shown inside the "AI Prompt Guide" modal.
Change this when: You want to add your own company's banking workflows to the Blueprint dropdown, or tweak the rules in the AI prompt template.
4. src/parser/markdownWorkflowParser.ts — The Markdown Translator
ELI5: Imagine reading a recipe line-by-line with a highlighter. Every time you see ## Node:, you start a new index card. Every time you see ### Payload, you copy the JSON block onto the back of that card. At the end, you double-check that every arrow points to a real card.
Step-by-step example of what parseWorkflowMarkdown(markdown) does:
Reads top metadata (--- ... ---): Extracts title, domain, feature, owner, and direction (LR or TB).
Reads ## Node: initiate_wire_api:
Creates a new node object with id: "initiate_wire_api".
Reads key: value lines like type: endpoint or endpoint: /api/v2/wires/initiate.
When it sees ### Payload followed by ```json ... ```, it collects all lines inside the fence into currentNode.payload.
When it sees ### Errors with - 422 | INSUFFICIENT_FUNDS | err_insufficient_funds | Available balance is lower..., parseErrorLine() splits on | into { statusCode: "422", code: "INSUFFICIENT_FUNDS", targetNodeId: "err_insufficient_funds", description: "..." }.
Reads ## Flows:
Turns - accounts_table -> initiate_wire_api : Submits wire payload [happy] into { source: "accounts_table", target: "initiate_wire_api", label: "Submits wire payload", kind: "happy" }.
Auto-links errors & checks for mistakes:
Even if someone forgot to write an arrow in ## Flows for an error listed in ### Errors, it automatically draws a red error arrow to targetNodeId.
Adds warnings/errors to diagnostics if a node ID is duplicated, an arrow points to a missing node, or an endpoint has zero documented error cases.
Change this when: You want the Markdown syntax to understand a new heading (like ### Security or ### Rate Limits) or be more flexible with how people write arrows.
5. src/parser/dagreLayout.ts — The Automatic Seat Planner
ELI5: Markdown doesn't say "Put box A at pixel x=100, y=200." If we put all boxes at (0, 0), they'd stack into one messy pile! buildLayoutGraph(...) uses the @dagrejs/dagre library like a wedding seat-planner to calculate clean (x, y) positions.
How it works with an example:
Filters paths: If pathFilter === 'error', it keeps only kind === 'error' arrows and the nodes touching them.
Calculates positions: Feeds each box's width (300px) and estimated height (estimateNodeHeight) plus all arrows into dagre.layout(dagreGraph). Dagre returns exact (x, y) coordinates flowing LR (left-to-right) or TB (top-to-bottom).
Styles the arrows:
error → Red (#DC2626) dashed line (6 4)
success → Green (#16A34A) solid line
async → Amber (#D97706) animated dashed line
happy → Dark slate (#334155) solid line
Walkthrough dimming: If a walkthrough simulation is running, unvisited nodes get isDimmed: true so the active path pops out.
Change this when: You want wider spacing between boxes (nodesep / ranksep), different arrow colors, or wider node cards (NODE_WIDTH).
6. src/components/BankingWorkflowNode.tsx — What One Graph Card Looks Like
ELI5: React Flow knows where to put a box, but this component draws what's inside the box.
Example: When spec.type === 'endpoint', NODE_TYPE_META picks a blue server icon and "API Endpoint" label, prints the spec.title, puts POST /api/v2/wires/initiate inside a monospace code strip, shows 2 lines of summary, and lists counts like Payload · Response · 4 errors at the bottom.
Handles: The little <Handle type="target" /> and <Handle type="source" /> circles are the snap-points where arrows plug in.
Change this when: You want to add a new node category color (e.g., webhook or kafka), change card width (w-[300px]), or display more/fewer details directly on the graph cards.
7. src/components/WorkflowGraphCanvas.tsx — The Interactive Whiteboard
ELI5: This is the big middle canvas where you pan, zoom, drag .md files onto the screen, and step through walkthroughs.
Key pieces inside:
<ReactFlow> renders the nodes and edges using nodeTypes = { bankingNode: BankingWorkflowNode }.
fitView runs automatically whenever layoutVersion or direction changes so the whole diagram centers nicely in view.
handleDrop: If you drag a .md file from your computer and drop it onto the canvas, it passes that file up to App.tsx via onDropMarkdownFile.
Walkthrough Bar (Panel position="top-center"): Appears only during a scenario walkthrough (Step 1 of 4), giving you Prev, Next, and Stop buttons.
Empty State: If you delete all ## Node: headings in the editor, it shows a friendly dropbox instead of a blank screen.
Change this when: You want to hide the MiniMap, change zoom limits (minZoom / maxZoom), or add an "Export PNG" button to the canvas.
8. src/components/MarkdownSpecEditor.tsx — The Left-Side Notepad
ELI5: This is the text editor where you see and edit the raw .md file, download it, or check for typos.
How features inside work:
Header stats: Counts lines (value.split('\n').length), nodes, and flows.
Action buttons: Copy (copies markdown), .md (downloads a .md file using Blob + URL.createObjectURL), and JSON (calls onExportJson to download the parsed object so an AI coding agent can read it directly).
Clickable Diagnostics Drawer: At the bottom, if diagnostics has errors or warnings (like L42: Flow references unknown target node), clicking that row runs jumpToLine(42), which scrolls the <textarea> and highlights line 42 for you!
Change this when: You want to swap the plain <textarea> for a full code editor like CodeMirror/Monaco later, or add new export formats.
9. src/components/NodeInspectorPanel.tsx — The Right-Side Magnifying Glass
ELI5: Because graph boxes stay compact so the diagram is easy to read, all the heavy details live here on the right. It has 3 modes:
Nothing selected: Shows the Feature Architecture Overview (total Nodes, Endpoints, Error States) and a clickable Architecture Nodes directory.
A Node is clicked (selectedNode): Shows CopyCodeBlock boxes for Request Payload and Expected Response, Response Parsing & Mapping rules, UI Display & State Rules, a Documented Error States table (with "Inspect handler →" buttons that jump straight to that error node!), and clickable Triggered By / Routes To hops.
An Arrow is clicked (selectedEdge): Shows the transition type (Error / Failure Path, 2xx Success Response, etc.) and clickable From / To node cards.
Change this when: You want to show a new field from WorkflowNodeSpec in the sidebar, or add a "Test Endpoint" / "Edit Node" form.
10. src/components/SchemaGuideModal.tsx — The Instruction Booklet Popup
ELI5: When you click AI Prompt Guide in the top bar, this modal pops up explaining the 3 rules (## Node:, ### subsections, ## Flows) and gives a one-click Copy AI Prompt button for AI_BLUEPRINT_PROMPT_TEMPLATE.
Change this when: You want to add screenshots, extra examples, or team-specific onboarding instructions inside the popup.
11. src/App.tsx — The Conductor Connecting Everything
ELI5: App.tsx is the manager standing in the middle holding all the shared memory (state) and handing each component what it needs.
What it manages:
Memory (useState + localStorage): Remembers your current markdown, fileName, workspaceMode (split / graph / editor), pathFilter (all / happy / error), directionOverride, selectedNodeId, selectedEdgeId, and activeSimPath. Every edit automatically saves to localStorage so a page refresh doesn't wipe your work.
The live pipeline (useMemo):
Code
markdown text
  ──▶ parseWorkflowMarkdown(markdown)  ──▶ workflow (nodes, edges, diagnostics)
  ──▶ buildLayoutGraph(workflow, ...)  ──▶ positioned React Flow nodes & edges
Path Finder (computeSimulationPaths):
Happy Path: Starts at the root UI node and walks forward along non-error arrows until the end.
Error Paths: Uses Breadth-First Search (BFS) to find the exact sequence of steps from the starting UI table down to each error arrow (for example: accounts_table → initiate_wire_api → err_insufficient_funds), powering the Walkthrough Scenario dropdown.
Layout & Responsiveness: Renders the 3-zone top <header>, the toolbar below it, the 3-column desktop workbench (Left Editor + Center Graph + Right Inspector), plus a slide-over inspector drawer on small screens (md:hidden).
Change this when: You want to add backend persistence (e.g., saving specs to a database or GitHub repo instead of localStorage), add keyboard shortcuts, or adjust the panel widths (w-[380px] xl:w-[430px]).
Quick Cheat Sheet: "Where do I go to change…?"
Change how .md files are read: src/parser/markdownWorkflowParser.ts
Add new fields to each node: src/types/workflow.ts → markdownWorkflowParser.ts → NodeInspectorPanel.tsx
Change how boxes look on the graph: src/components/BankingWorkflowNode.tsx
Change spacing or arrow colors: src/parser/dagreLayout.ts
Add or edit starter banking examples: src/data/bankingPresets.ts
Change top bar, filters, or walkthrough logic: src/App.tsx
