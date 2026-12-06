import { describe, expect, it } from 'vitest';
import { claudeCode } from '../src/core/claudeCode';
import { FlowEventSchema, eventMatches } from '../src/core/events';
import { loadWorkspace } from '../src/core/loader';

const RUN = '/home/u/runs/devops-studio-acme-2026-12-05';
const DS = '/home/u/flow-tower/examples/devops-studio';

const { workspace } = await loadWorkspace('examples/devops-studio/devops-studio.tower.yaml');
const tower = Object.values(workspace.towers).find((t) => t.name === 'DevOps Studio');
const nodes = (tower?.layers ?? []).flatMap((l) => l.nodes);

type Payload = Record<string, unknown>;

/** Keys of the tower's nodes lit by a hook payload (or by an event, which skips the adapter). */
function lit(payload: Payload): string[] {
  const events = 'kind' in payload ? [payload] : claudeCode(payload);
  const parsed = events.map((e) => FlowEventSchema.parse(e));
  return nodes.filter((n) => parsed.some((e) => eventMatches(n, e))).map((n) => n.key).sort();
}

// A fresh session per test keeps the adapter's per-session memory from leaking between tests.
let counter = 0;
const next = () => `s${++counter}`;

const tool = (session: string, tool_name: string, tool_input: Payload, agent_id?: string): Payload => ({
  hook_event_name: 'PreToolUse', session_id: session, tool_name, tool_use_id: `u${++counter}`, tool_input, ...(agent_id ? { agent_id } : {}),
});
const bash = (command: string) => tool(next(), 'Bash', { command });

/** Launches a subagent the way Claude Code does and returns its id and session; lit() of its hooks carries the role. */
function launch(description: string) {
  const session = next();
  const id = `a${++counter}`;
  const call = `c${++counter}`;
  claudeCode({ hook_event_name: 'PreToolUse', session_id: session, tool_name: 'Agent', tool_use_id: call, tool_input: { description, subagent_type: 'general-purpose', prompt: 'x' } });
  claudeCode({ hook_event_name: 'PostToolUse', session_id: session, tool_name: 'Agent', tool_use_id: call, tool_input: { description, subagent_type: 'general-purpose', prompt: 'x' }, tool_response: { agentId: id, status: 'async_launched' } });
  return { session, id, start: { hook_event_name: 'SubagentStart', session_id: session, agent_id: id, agent_type: 'general-purpose' } };
}

describe('DevOps Studio lights up live in Claude Code', () => {
  it('finds the tower', { timeout: 20000 }, () => {
    expect(nodes.length).toBeGreaterThan(0);
  });

  it.each([
    [`node examples/devops-studio/scripts/inventory.mjs ${RUN}/api --context ${RUN}/context.md --out ${RUN}/facts.json`, ['inventory.facts', 'inventory.map', 'inventory.scan', 'panel.lead']],
    [`GITLEAKS_CONFIG=${RUN}/gitleaks.toml node examples/devops-studio/scripts/scanners.mjs ${RUN}/facts.json`, ['inventory.facts', 'inventory.tools', 'kit.clis', 'panel.lead']],
    [`node examples/devops-studio/scripts/checks.mjs ${RUN}/facts.json --out ${RUN}/scorecard.json`, ['checks.checklist', 'checks.evaluate', 'checks.scorecard', 'inventory.facts', 'panel.lead']],
    ['node examples/devops-studio/scripts/stale-cards.mjs --today 2026-12-05', ['checks.cards', 'checks.freshness', 'panel.lead']],
    [`node examples/devops-studio/scripts/check-grounded.mjs ${RUN}/report.md ${RUN}/facts.json`, ['panel.lead', 'synthesis.grounded']],
    [`node examples/devops-studio/scripts/check-drafts.mjs ${RUN}/drafts ${RUN}`, ['panel.lead', 'synthesis.drafts_run']],
    [`node examples/devops-studio/scripts/check-reader.mjs ${RUN}/report.md --template examples/devops-studio/report-template.md --readers ${RUN}/readers`, ['panel.lead', 'synthesis.readable']],
    [`node examples/devops-studio/scripts/repos.mjs list acme --run ${RUN}`, ['intake.org', 'panel.lead']],
    [`node examples/devops-studio/scripts/repos.mjs check --run ${RUN}`, ['intake.allrepos', 'intake.org', 'panel.lead']],
    [`node examples/devops-studio/scripts/plan.mjs --run ${RUN}`, ['inventory.plan', 'panel.lead']],
    [`node examples/devops-studio/scripts/ready.mjs ${RUN}/facts.json`, ['inventory.ready', 'panel.lead']],
    [`actionlint ${RUN}/drafts/api/.github/workflows/ci.yml`, ['kit.clis', 'panel.lead', 'synthesis.lint']],
    ['git -C /home/u/api switch -c devops-studio/2026-12-05', ['delivery.branch', 'panel.lead']],
    ['gh pr create --draft --head devops-studio/2026-12-05 --title t', ['delivery.pr', 'panel.lead']],
  ])('Bash %s', { timeout: 20000 }, (command, keys) => {
    expect(lit(bash(command))).toEqual(keys);
  });

  it.each([
    ['DevOps release', 'panel.release'],
    ['DevOps cicd', 'panel.cicd'],
    ['DevOps testing', 'panel.testing'],
  ])('subagent %s starts', { timeout: 20000 }, (role, key) => {
    expect(lit(launch(role).start)).toEqual([key]);
  });

  it('security reads a card and a fact file', { timeout: 20000 }, () => {
    const s = launch('DevOps security');
    expect(lit(tool(s.session, 'Read', { file_path: `${DS}/cards/SEC-API.md` }, s.id))).toEqual(['checks.cards', 'panel.security']);
    expect(lit(tool(s.session, 'Read', { file_path: `${RUN}/facts.json` }, s.id))).toEqual(['inventory.facts', 'panel.security']);
  });

  it('data uses a MongoDB MCP tool', { timeout: 20000 }, () => {
    const s = launch('DevOps data');
    expect(lit(tool(s.session, 'mcp__mongodb__find', { query: {} }, s.id))).toEqual(['kit.mongo_mcp', 'panel.data']);
  });

  it('synthesizer writes the report', { timeout: 20000 }, () => {
    const s = launch('DevOps synthesizer');
    expect(lit(tool(s.session, 'Write', { file_path: `${RUN}/report.md`, content: 'x' }, s.id))).toEqual(['delivery.report', 'delivery.roadmap', 'synthesis.synthesize']);
  });

  it('fact checker writes the checked report', { timeout: 20000 }, () => {
    const s = launch('DevOps fact checker');
    expect(lit(tool(s.session, 'Write', { file_path: `${RUN}/report.checked.md`, content: 'x' }, s.id))).toEqual(['delivery.report', 'synthesis.factcheck']);
  });

  it.each([
    ['npm test'],
    ['git checkout -- examples/devops-studio/devops-studio.tower.yaml'],
    ['gh pr create --title "DevOps Studio: live view" --body-file b.md'],
    ['gh pr create --draft --head feat/12-x --title t'],
    ['gh api repos/acme/api/branches/main/protection'],
    ['actionlint /home/u/other/drafts/ci.yml'],
  ])('Bash %s lights nothing', { timeout: 20000 }, (command) => {
    expect(lit(bash(command))).toEqual([]);
  });

  it('lights nothing for unrelated work', { timeout: 20000 }, () => {
    expect(lit(tool(next(), 'Read', { file_path: `${DS}/cards/SEC-API.md` }))).toEqual([]);
    expect(lit({ kind: 'agent.start', source: 'squad', agent: 'security' })).toEqual([]);
    const s = launch('Security review of the hub');
    expect(lit(tool(s.session, 'Read', { file_path: '/x/y.ts' }, s.id))).toEqual([]);
    expect(lit({ hook_event_name: 'UserPromptSubmit', session_id: 's', prompt: 'review my service' })).toEqual([]);
  });

  it('the Agent call alone lights the expert', { timeout: 20000 }, () => {
    expect(lit({ hook_event_name: 'PreToolUse', session_id: next(), tool_name: 'Agent', tool_use_id: `u${++counter}`, tool_input: { description: 'DevOps observability', subagent_type: 'general-purpose', prompt: 'x' } })).toEqual(['panel.observability']);
  });

  it('a DevOps subagent reading a file outside the run lights only itself', { timeout: 20000 }, () => {
    const s = launch('DevOps release');
    expect(lit(tool(s.session, 'Read', { file_path: '/home/u/other/facts.json' }, s.id))).toEqual(['panel.release']);
  });
});
