---
name: flow-tower-trace
description: Record how a tower ran and read it in Trace and Analysis, for any tower - a session of Claude Code, Codex, Pi or Hermes, the dev squad, or a system with its own runs. Use when the user asks to see how their tower or agents ran, to connect Trace and Analysis to a tower, to record a session or a run, why the tabs Trace and Analysis are missing or empty, or what went well and wrong in a run.
---

# Flow Tower: see how a tower ran

CLI: `{{FLOW_TOWER_CLI}}` (setup: see the [flow-tower skill](../flow-tower/SKILL.md)).

The same tower has three workspaces: **Tower** is how it is made, **Trace** is how it ran, **Analysis** is what went
well, what went badly and what to improve. They work for every tower; only the way the runs are recorded changes.

## 1 · Turn the recording on

It is off by default, because it keeps prompts and tool results. Say this to the user and turn it on only when they
agree: `runs.db` in the user folder, on this machine only, texts for 14 days and rows for 395.

Set `"tracing": true` in `config.json` of the user folder (`~/.config/flow-tower`, or `FLOW_TOWER_HOME`), leaving its
other keys as they are. It needs Node 22.13 or later.

## 2 · Record the runs

A job appears only under the tower it names, so start from the tower: `{{FLOW_TOWER_CLI}} validate <tower>`.

| What runs the tower | How its runs are recorded |
|---|---|
| Claude Code | `{{FLOW_TOWER_CLI}} record claude-code <session.jsonl> --tower <tower>`, past sessions included |
| Codex, Pi | `{{FLOW_TOWER_CLI}} record codex <session.jsonl> --tower <tower>`, or `record pi` |
| Hermes | `{{FLOW_TOWER_CLI}} record hermes <session id> --tower <tower>` |
| The dev squad | By itself, at every run. `tower` in `squad.json` must be the `name` of the tower ([squad skill](../flow-tower-squad/SKILL.md)) |
| Your own system | It writes its rows as JSON, then `{{FLOW_TOWER_CLI}} record rows <file.json>` |

**A session.** Where each program keeps it, and which figures it has:
[docs/trace.md](../../docs/trace.md#record-a-session). One session is one job, with a run for each turn of the main
agent and of each subagent found. Find the session by its project and time; do not read its texts to the user.
Record it again after more work: the job is replaced, never doubled. When the command says that an agent has no node in
the tower, ask the user whether the tower lacks it, or give a node `match: ["agent:<name>"]`, then record again.

No program says how the session ended. Ask the user, never guess, and add `--delivered "<what>"` or
`--failed "<why>"`.

**Your own system.** The fields are in [docs/trace.md](../../docs/trace.md#record-your-own-system). Give each run its
`node`, and write what is known only: no invented cost, times or tokens.

**Phases.** Trace groups the runs in plan, work and review by the `stage` of their node. Reviewers are found by their
role; give `stage: plan` to the nodes that plan, and `stage: review` to those that check without a name that says so.
A plan run that starts after the work has begun counts as work. Jobs already recorded follow the tower as it is now.

## 3 · Check that it is there

1. Open the tower: `{{FLOW_TOWER_CLI}} <tower>`. **Tower · Trace · Analysis** are in the top bar.
2. Open Trace: the newest job of this tower opens by itself, the others are in the list over the time bar.
3. Select a run, then **Show in the tower**: it must select the node that did the work.

No tabs or no job: see "When something is missing" in [docs/trace.md](../../docs/trace.md).

## 4 · Read it with the user

- **Trace**: replay the job, stop at the red marks, open a run down to its prompts and tool calls.
- **Analysis**: how it ended (an outcome, a merge, a gate, or the last checks and reviews), what to improve first, where time and money went, which files came back.
- **The recent jobs together**: `{{FLOW_TOWER_CLI}} analysis <tower>` prints the figures of each node over the last 20 jobs of each source (`--last` for more), by the same rules; `--json` for you.

Say what the figures cannot tell. A recorded session has no checks, and often no cost: the command
says what was not in it. "No end recorded" means that
nobody said how it ended: it is not a failure.

## 5 · Improve

Use the figures as evidence in the [optimize skill](../flow-tower-optimize/SKILL.md): which node was slow, failed or
went round again, and in how many jobs. Change the tower and the code only with the user's approval, run again, record
again, and compare with `{{FLOW_TOWER_CLI}} analysis <tower> --since <date of the change>`. Under three jobs on a side they
are examples, not a trend.

**Never** send `runs.db` or a saved job anywhere: the texts can hold secrets that no filter knows.
