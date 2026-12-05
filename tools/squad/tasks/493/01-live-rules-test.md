# 493-01: a test proves which DevOps Studio nodes a Claude Code run lights

Rules: English only; edit only Files; write the minimum; comments explain why. TypeScript test under vitest, no new dependencies. Write the file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). `npm run typecheck` covers tests: no implicit any, narrow possibly-undefined values before use. Each `it` with { timeout: 20000 }. The test may read examples/devops-studio/devops-studio.tower.yaml (that is what it checks). Verify: run the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#493): the DevOps Studio tower now has `match:` rules so that a review run in Claude Code lights its nodes live. They depend on how the Claude Code adapter turns hook payloads into events (the subagent's `role` is the `description` of its `Agent` call; a `Bash` call's `message` is its command). A test must catch a rule or adapter change that breaks the wiring, and a rule that lights the studio during unrelated work.

Read first: src/core/claudeCode.ts (`claudeCode(raw)`: PreToolUse of `Agent` registers the role, PostToolUse with `tool_response.agentId` binds that id to it, later hooks with that `agent_id` carry the role), src/core/events.ts (`FlowEventSchema`, `eventMatches(node, event)`), tests/examples.test.ts (how `loadWorkspace` from '../src/core/loader' loads a tower), and the `match:` lines of examples/devops-studio/devops-studio.tower.yaml.

1. New tests/devops-studio-live.test.ts. Load the tower with `loadWorkspace('examples/devops-studio/devops-studio.tower.yaml')`, take the tower named `DevOps Studio`, and write a helper `lit(payload)` that runs `claudeCode(payload)`, parses each result with `FlowEventSchema.parse`, and returns the sorted keys (`node.key`, e.g. `panel.lead`) of every node of that tower for which `eventMatches` is true. A payload that already has `kind` (an event, not a hook) skips `claudeCode`.
   Build hooks as: Bash = `{ hook_event_name: 'PreToolUse', session_id: 's', tool_name: 'Bash', tool_use_id: <unique>, tool_input: { command } }`; another tool the same with its `tool_name`/`tool_input`, plus `agent_id` when a subagent calls it. Launch a subagent with two calls: PreToolUse `{ tool_name: 'Agent', tool_use_id: c, tool_input: { description, subagent_type: 'general-purpose', prompt: 'x' } }`, then PostToolUse with the same `tool_use_id` and `tool_response: { agentId: id, status: 'async_launched' }`; then `{ hook_event_name: 'SubagentStart', session_id: 's', agent_id: id, agent_type: 'general-purpose' }` lights it. Use a unique session id per test so the adapter's per-session memory does not leak between tests.
2. Cases (RUN = '/home/u/runs/acme', DS = '/home/u/flow-tower/examples/devops-studio'), expected keys exactly:
   - Bash `node examples/devops-studio/scripts/inventory.mjs RUN/api --context RUN/context.md --out RUN/facts.json` → inventory.facts, inventory.map, inventory.scan, panel.lead
   - Bash `GITLEAKS_CONFIG=RUN/gitleaks.toml node examples/devops-studio/scripts/scanners.mjs RUN/facts.json` → inventory.facts, inventory.tools, kit.clis, panel.lead
   - Bash `node examples/devops-studio/scripts/checks.mjs RUN/facts.json --out RUN/scorecard.json` → checks.checklist, checks.evaluate, checks.scorecard, inventory.facts, panel.lead
   - Bash `node examples/devops-studio/scripts/stale-cards.mjs --today 2026-12-05` → checks.cards, checks.freshness, panel.lead
   - Bash `node examples/devops-studio/scripts/check-grounded.mjs RUN/report.md RUN/facts.json` → panel.lead, synthesis.grounded
   - Bash `actionlint RUN/drafts/api/.github/workflows/ci.yml` → kit.clis, panel.lead, synthesis.lint
   - Bash `gh api repos/acme/api/branches/main/protection` → kit.gh, panel.lead
   - Bash `git -C /home/u/api switch -c devops-studio/2026-12-05` → delivery.branch, panel.lead
   - Bash `gh pr create --draft --head devops-studio/2026-12-05 --title t` → delivery.pr, panel.lead
   - SubagentStart of a subagent launched as `DevOps release` → panel.release; of `DevOps cicd` → panel.cicd; of `DevOps testing` → panel.testing
   - `DevOps security` subagent: Read `{ file_path: DS/cards/SEC-API.md }` → checks.cards, panel.security; Read `{ file_path: RUN/facts.json }` → inventory.facts, panel.security
   - `DevOps data` subagent: tool `mcp__mongodb__find` → kit.mongo_mcp, panel.data
   - `DevOps synthesizer` subagent: Write `{ file_path: RUN/report.md, content: 'x' }` → delivery.report, delivery.roadmap, synthesis.synthesize
   - `DevOps fact checker` subagent: Write `{ file_path: RUN/report.checked.md, content: 'x' }` → delivery.report, synthesis.factcheck
   Nothing lit (empty array):
   - Bash `npm test`; Bash `git checkout -- examples/devops-studio/devops-studio.tower.yaml`; Bash `gh pr create --title "DevOps Studio: live view" --body-file b.md`; Bash `gh pr create --draft --head feat/12-x --title t`
   - main session (no agent_id) Read `{ file_path: DS/cards/SEC-API.md }`
   - the event `{ kind: 'agent.start', source: 'squad', agent: 'security' }`
   - a subagent launched as `Security review of the hub` reading `/x/y.ts`
   - `{ hook_event_name: 'UserPromptSubmit', session_id: 's', prompt: 'review my service' }`

Files: tests/devops-studio-live.test.ts +
