# 493-02: the live test follows the run folder rule and covers what review found

Rules: English only; edit only Files; preserve existing work; change only the lines this task names and append the new cases; never rewrite or empty the file. TypeScript under vitest, no new dependencies. `npm run typecheck` covers tests. Each new `it` with { timeout: 20000 } as its second argument. Verify: run the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#493 review): the tower's rules for the linters, the facts, the scorecard and the report now look inside the run folder, which the lead names `devops-studio-<project>-<run date>`, and `gh api` no longer lights anything (it carries no mark of the run). tests/devops-studio-live.test.ts still uses the old folder and expectations, so 5 tests fail now. Review also found that the test never shows that the `Agent` call alone (PreToolUse) lights the expert, whatever order its later hooks arrive in.

Read tests/devops-studio-live.test.ts and the `match:` lines of examples/devops-studio/devops-studio.tower.yaml.

1. tests/devops-studio-live.test.ts:6: `const RUN = '/home/u/runs/acme';` becomes `const RUN = '/home/u/runs/devops-studio-acme-2026-12-05';`.
2. Line 53: the case `['gh api repos/acme/api/branches/main/protection', ['kit.gh', 'panel.lead']],` is removed from that table, and the command `gh api repos/acme/api/branches/main/protection` is added to the commands of the existing "nothing lit" table (the one asserting `toEqual([])` around line 95).
3. Add to that same "nothing lit" table the command `actionlint /home/u/other/drafts/ci.yml`.
4. Append a new `it('the Agent call alone lights the expert', ...)`: a single PreToolUse hook `{ hook_event_name: 'PreToolUse', session_id: <new session>, tool_name: 'Agent', tool_use_id: <unique>, tool_input: { description: 'DevOps observability', subagent_type: 'general-purpose', prompt: 'x' } }` gives `['panel.observability']` (no PostToolUse, no SubagentStart before it).
5. Append a new `it('a DevOps subagent reading a file outside the run lights only itself', ...)`: launch `DevOps release` with the existing `launch` helper; its Read of `{ file_path: '/home/u/other/facts.json' }` gives `['panel.release']`.

Files: tests/devops-studio-live.test.ts
