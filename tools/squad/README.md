# tools/squad: the dev squad runner

One Dev Squad workflow driven by your existing Pi, Codex, Claude Code, Hermes or other skill-capable session
as lead. Specialists use configurable OpenRouter models, independently of the lead harness. A few scripts and
a task file, no build step, no dependency beyond Node >=22.12, git and an OpenRouter key. It ran
every field session of this repo, and it runs on **your own project** too (#265). It cannot cover every project's
case: an edge case gets an explicit setting (`squad.json`, an env variable, a flag) with today's behaviour as the
default, never a guess, so each project adapts it to its own rules.

Get started:

```bash
node <flow-tower>/bin/flow-tower.js squad init ~/my-project   # runner into tools/squad/, squad.json detected
node <flow-tower>/bin/flow-tower.js squad key                 # your OpenRouter key, into the user folder
node <flow-tower>/bin/flow-tower.js squad doctor ~/my-project # local readiness, no paid calls
node <flow-tower>/bin/flow-tower.js install-skill             # the flow-tower-squad skill for your agent
git -C ~/my-project add tools/squad .gitignore && git -C ~/my-project commit -m "chore: add the dev squad"
```

Commit what init wrote before the first step: each worktree reads `tools/squad/squad.json` from its branch.

Then ask your agent to work an issue with the squad: the [flow-tower-squad skill](https://github.com/JamesMoriartyDecripto/flow-tower/blob/main/skills/flow-tower-squad/SKILL.md)
is the lead's procedure. `tools/squad/squad.json` holds what is specific to a project (below).

The **single canonical Dev Squad tower** is [`examples/dev-squad`](https://github.com/JamesMoriartyDecripto/flow-tower/blob/main/examples/dev-squad/README.md).
Init installs its eight layers at `tools/squad/squad.tower.yaml` and its supporting files (role cards, a sample
`squad.json`, the task template and the nested runner-loop tower) in `tools/squad/dev-squad/`.
The lead follows the portable skill to coordinate triage, planning, research, coding, testing, documentation,
review, security and verification. These scripts execute the specialist tasks; they do not replace the lead
with an autonomous scheduler. The squad depends on no SDK: no Claude account, webhook or deployment, only Node,
git and one OpenRouter key (#355).
The skill is portable guidance; actual harness trials are tracked in #333, not inferred from installation.

`--force` refreshes runner scripts and fills missing bundle files, but preserves existing towers and bundle edits.
To replace an older reduced tower, back it up, remove `tools/squad/squad.tower.yaml`, and rerun init with `--force`;
review and port your customizations from the backup. No automatic replacement risks losing user work.

## squad.json

Read by `run.mjs`, `oneshot.mjs`, `pack.mjs` and `steps.sh` from `<repo>/tools/squad/squad.json`; `squad init` writes
it from what the project's files say. A missing file gives the defaults.

| Key | Meaning | Default |
|---|---|---|
| `project` | one line on the stack; it opens every model's system prompt | empty |
| `commands` | `check` (required: must pass after every step), optional `typecheck`, `test` (`{file}` is the test file), `lint`, and `setup`, which the autopilot runs once in each fresh worktree, read from the main checkout (`npm ci`, #462). Split on spaces and run without a shell: no pipes or quotes (wrap them in a package script) | `check: npm run check` |
| `write` | folders the coder may write | `src, tests` |
| `review` | folders the review diff covers | `src` |
| `base` | the branch diffs are taken against; the review pack uses `origin/<base>` when the local branch is behind it | `origin/main` |
| `rules` | extra lines every model sees, after the shared style line (`STYLE_RULES` in `config.mjs`: language, comments, file size, efficiency without added complexity) | none |
| `style` | `language` and `maxFileLines` the shared style line, the task Rules line and the review focus state, so a project's own `rules` never contradict them (#404) | `English`, `400` |
| `skills` | `{ "<role>": ["<name>", …] }`: [project skills](#project-skills) added to that role's system prompt | none |
| `extras` | flow-tower-only tools (`validate`, `dryrun`) | none |
| `models` | per-role model IDs; `--model` overrides one call | the table below; extra roles inherit a family unless explicitly configured |
| `tower`, `source`, `cli` | the tower name the live events go to, their source, the flow-tower CLI path | `Dev Squad`, `dev-squad`; the CLI from `FLOW_TOWER_CLI`, then `tools/squad/.cli` (written by init, git-ignored), then PATH |

## Roles

| Role | Model | Why | Writes |
|---|---|---|---|
| Lead (your current harness) | the session model | plans, verifies, commits | task files, commits |
| Coder | `anthropic/claude-haiku-5.5` | cleanest result, 11 steps (#126); `CODER_MODEL` overrides | the `write` folders of squad.json (or `--write a,b`) |
| Reviewer | `minimax/minimax-m3.1-flash` | saw 7 of 12 kept defects on four real pull requests, no critical or high finding on a clean head (#447) | nothing (read-only, JSON verdict) |
| Security | `minimax/minimax-m3.1-flash` | 0 failed runs in 24, 6 of 12 defects seen (#447) | nothing (read-only, JSON verdict) |
| Architect | `openai/gpt-6.1-terra` | 9/9 plans from real issues (#362, #447) | nothing |
| Lead-judge | `google/gemini-4-carbon` | 18/18 keep/drop sets on real review findings (#447) | nothing |
| Researcher, verifier | `z-ai/glm-5.3-flash` | the model they ran on before #447; not measured | nothing |

Additional loop roles: `triage`, `architect`, `researcher`, `tester`, `verifier`, `doc-writer`. Their node IDs
come from the same canonical tower. Configure `models.<role>` or pass `--model`; triage, tester and doc-writer
inherit the coder model, and a read-only role with no default of its own would inherit the reviewer's. Only coder and doc-writer have file-write tools;
doc-writer requires explicit `--write` folders and never inherits coder folders. Only reviewer/security require
JSON gate verdicts and support `--oneshot`/`--batch`; the lead judge supports `--oneshot`; other roles use the tool loop.

```bash
node tools/squad/run.mjs --role architect --task /tmp/plan.md --repo ../wt-123 --issue 123
node tools/squad/run.mjs --role doc-writer --write docs --task /tmp/docs.md --repo ../wt-123 --issue 123
```

The `diff` tool of a run compares against `squad.json`'s `base`; `--base <rev>` sets it for one run, so a tester on a
branch stacked on an open PR judges only its own commits. The diff starts with `git log --oneline` of those commits (#425).

Path guards constrain direct file tools, not test-command side effects. All loop roles can run configured
project checks; only do this in trusted projects (use OS isolation where appropriate). No global issue spending
cap is enforced: agree a budget, bound calls with `--steps`, inspect the ledger and stop before exceeding it.
Read-only here does not promise an OS sandbox. There is no advertised autonomous `squad run` command.

All at low reasoning effort: quick passes, and the review rounds re-check the work. The numbers come from benchmarks
on this runner, not generic ones: [2026-11-22 squad roles](https://github.com/JamesMoriartyDecripto/flow-tower/blob/main/examples/model-benchmark/results/2026-11-22-squad-roles.md)
(four real pull requests of this repository) and [2026-10-27 squad roles](https://github.com/JamesMoriartyDecripto/flow-tower/blob/main/examples/model-benchmark/results/2026-10-27-squad-roles.md),
which also walks a fresh project from `squad init` to a fixed security finding for $0.0121. [OpenRouter](https://openrouter.ai) is just the gateway.
Reviewer and security share one model since #447: on real pull requests no single pass saw more than 7 of the 12 kept
defects, and more passes of different models saw more (#450).

## A task file

One or two items, never a whole issue. The coder has a step budget, and the Flash coder hit it twice on
multi-item tasks (#75). Small enough that a green check (`commands.check`) means the item is done.

```markdown
# 113a: the runner takes --repo

Rules: English only; no comment but the kinds the style rules keep; files under ~400 lines; never touch secret files.
Verify with the project's check (via `run check`), then `finish` with the output.

- In tools/squad/run.mjs resolve the repo from --repo, default the git root of the current directory.
- Writable: tools/ only.

Files: tools/squad/run.mjs
```

Header rules beat a long prompt: state the language, the comment rule, the file size, and the exact
verification command. End with `finish` and its report format, so the run has one exit.

The `Files:` line is a contract, checked after the step (`files-check.mjs`): every entry must appear in the step's
changes (tracked diff since the step started, plus new untracked files), else the step is RED with the missing paths.
Green tests alone are not enough: on #65 a step passed its own tests with half its task missing (#176). Entries are
comma-separated; a directory or a glob (`*` within one segment, `**` any depth) is satisfied by any changed path under or
matching it; a trailing `+` marks a new file; `(optional)` drops the entry from the check. Only the last `Files:` line counts.

Coders end their report with `Known gaps:` (or `Known gaps: none`); `steps.sh` prints them under each step, and the
lead reads them before the next step: gaps never stop the chain.

## Project skills

Know-how that only some jobs need (a shell version, how tests import a module) goes in a skill, not in every task
file (#432). A skill is `tools/squad/skills/<name>.md`: when it applies and what to do, a few lines. `squad.json`
`skills` gives a role its skills for every run; a task's `Skills: <name>, <name>` line adds skills for that run
only, chosen by the lead. `run.mjs` appends them to the system prompt, after every other rule. Names only
(`a-z`, `0-9`, `-`), regular files only, 4 KB per skill and 12 KB per run; a missing or refused skill stops the run
before any request, naming it, and `squad doctor` checks the configured ones. With none set, prompts are unchanged.
This repo's: `bash-3-2`, `file-size`, and the coding standards (#457): `code-standards`, given to the
coder and the reviewer on every run so code is written and judged by the same rules (a finding cites the rule), and
`tests`, named on the `Skills:` line of a step that adds or changes a test (the unattended lead's planner adds it
itself to a step whose `Files:` names a test, when the project has the file); `design` goes to the architect: data
shape first, two shapes compared, vertical steps with their test. The lead keeps them: a rule comes from the
principles the maintainer works by or from a real failure, named by issue; it leaves once a test, a lint or `steps.sh`
enforces it; when a review or a red step shows a mistake no rule covers, the lead adds one at the issue close.

## A step chain

```bash
git worktree add ../wt-113 -b fix/113-tools      # one worktree per task: two coders never share a checkout
tools/squad/steps.sh 113 tasks/113 tools "keep the squad runner in the repo"
# after the merge, from the main checkout: nothing stays behind (stop any scratch server by the PID on its port too)
git -C ../wt-113 status -s && git -C ../wt-113 log @{u}..   # both empty, or ask before going on
git worktree remove ../wt-113 && git branch -d fix/113-tools
```

`steps.sh <issue> <dir> <write-dirs> <title>` (bash) runs `run.mjs` on every `dir/*.md` in order, one commit per step. Every file in `dir` runs as a coder step, so keep a doc-writer or other role task in its own folder.
`<write-dirs>` is a comma-separated list, same as `run.mjs --write` (e.g. `src,tests` or `tools/squad`). `REPO` picks the worktree
(default: this checkout); `NODE` picks the Node binary (default `node`; e.g. `NODE=/opt/node22/bin/node` where the
system Node is older than 22). For simple tasks, `CODER_MODEL=openai/gpt-6-luna`. It stops at the first red step: a failed
coder run, no change at all, a red check, or a `Files:` entry the step did not touch. A step whose commit
(`<title>, step <name> (#<issue>)`) is already on the branch is skipped, so a folder can be run again after a fix.
The coder may write the `write-dirs` plus the folder of every `Files:` entry. Each commit stages only the step's own
paths: changes inside those folders or matching `Files:`. A root file such as `package.json` must therefore be listed in
`Files:`. Anything else the coder changed is reported as `CHANGED, NOT COMMITTED` or `UNTRACKED LEFT` and stays out.
Local changes that exist before the run (your own uncommitted edits, the task files) are listed at the start and
never staged; a step that modifies one of them, or that names one exactly in `Files:`, is RED. To continue a red step,
edit its task file (it runs again first, on its own leftovers) and rerun with `SQUAD_ADOPT=<paths>` (comma-separated, a
trailing `/` names a folder): those leftovers count as the step's work, not yours (#416). Undo first the part of the leftovers that made the step red (`git checkout -- <file>` or a hand edit): the next run builds on what you adopt, and on #462 an adopted wrong sentence led the coder to change the test that quoted the right one. Probe files the coder dropped (`tmp*`, `probe`, `scratch`) are
removed first. The script runs from a temporary copy of itself, so a step may edit `steps.sh`. Trailers are session-specific, so pass them in
`SQUAD_TRAILERS` (one per line) or leave them out. Each step commit is signed off (`git commit -s`, the DCO rule in CONTRIBUTING.md) with the git identity of whoever runs the squad.

`run.mjs` needs `OPENROUTER_API_KEY`: the environment, else `~/.config/flow-tower/.env` (or `FLOW_TOWER_HOME`), else the
git-ignored `.env` of the checkout. The key never leaves the process and is never printed. `--node specialists.coder`
names the tower node that shows the run live; `ev.sh` posts those events to `FLOW_TOWER_URL` (default
`http://127.0.0.1:5317`) and is silent when no tower listens.

## A review

```bash
node tools/squad/pack.mjs --role reviewer --issue 113 --repo ../wt-113 > tasks/113-review.md
node tools/squad/run.mjs --model minimax/minimax-m3.1-flash --role reviewer --node quality.reviewer \
  --task tasks/113-review.md --issue 113 --repo ../wt-113
```

The reviewer is read-only and answers in one request, so the task holds everything it needs: `pack.mjs` embeds the
brief (the issue, or `--brief <file>`), the diff, the files that changed and the answer format (JSON with a `verdict`
and a finding list, each finding `file:line`, its quote, what is wrong, why with its proof, a fix). A finding shows the input or
the sequence that goes wrong, names the code it depends on when the task does not show it, and is about something the change
introduces, or makes reachable or worse (#559). Read the log
afterwards: `<role>-<ms>.log` in `squad-logs/` beside the cost ledger (`SQUAD_LOGS` overrides, #453) holds every call.

```bash
node tools/squad/pack.mjs --role security --issue 113 --repo ../wt-113 > tasks/113-security.md
node tools/squad/run.mjs --model minimax/minimax-m3.1-flash --role security --node quality.security \
  --task tasks/113-security.md --issue 113 --repo ../wt-113
```

Start the review and the security pass together (each in the background, then `wait`): both are read-only and
independent, so the wait is the slower of the two. Each run writes its own role log and its own ledger line.

## The merge gate

```bash
node tools/squad/gate.mjs --pr 300 --review /tmp/299-review.out --security /tmp/299-security.out --repo ../wt-299
```

The last check before you merge, and a script, not a model, so it cannot hallucinate. It reads `gh pr checks`,
`gh pr view` and `git rev-parse HEAD`, parses the two passes' answers and prints `READY` (exit 0) or `NOT READY`
(exit 1) with one line per reason: a CI check not passed, a draft, a pull request that is not mergeable, a worktree not
at the pull request head or with uncommitted changes, a missing verdict, a pass that did not review the
pull request head, a critical or high finding. The findings decide (#449): the pack asks for `changes` exactly when a
finding is critical or high, so a `changes` verdict without one is a malformed answer, refused with its own reason. It never merges and never approves. Both passes give every finding a
severity (critical, high, medium, low). `gate.mjs` blocks on critical and high, and on a finding with no known severity
(a malformed answer fails closed); medium and low do not block it. A gate of your own keys on
those severities, never on an empty findings list (#427). Both are the model's judgement, not proof: a pass
steered by the diff can call a real issue `low` as easily as it can approve with no finding, so the lead still reads
every finding before a merge.

Only a packed review counts. `pack.mjs` writes `Reviewed commit: <sha>` on the task's third line when the tree is
clean (it leaves the line out, with a warning, when it is not: the diff would hold uncommitted edits). The line after it is `Merge base: <sha>`: the diff is taken from the merge base of `--base` and
the head, so changes the base gained after the branch started are not shown as reverted (#452). `run.mjs`
prints it back as the second line of its output, `reviewed: <sha>`, right after `mode:`. The gate reads that line
only there, so a `reviewed:` line a model writes in its answer counts for nothing. Without a commit (a tool-loop
review, a pack from a dirty tree) the runner prints `reviewed: none`, so line 2 is never the model's, and the gate
refuses that review: a file's age proves nothing about what it reviewed.

Every finding must quote its line (`pack.mjs` asks for it). The gate looks for the quote within 3 lines of the cited
`file:line`, ignoring spacing and a copied `+`/`-` diff marker, reading only files inside the repo and never secret
ones. A quote under 8 characters, or with no letter or digit, proves nothing (`}` matches anywhere) and counts as
unverified too. A finding whose quote is not there is listed as **unverified**: a line the model may have made up.
Nobody acts on one before checking it in the code. Below high it does not block, since a wrong quote should not stop a
good change. A critical or high one blocks even unverified: check it, and if it is not real, run the pass again (a
made-up finding rarely comes back).

## The unattended runner (#320)

`node tools/squad/runner.mjs` works issues labelled `squad:go` with no session open. The procedure lives in code; models make only the judgement calls:
triage, the architect's plan (`openai/gpt-6.1-terra` by default), the lead-judge's keep/drop on review findings (`google/gemini-4-carbon`),
the verifier. One issue at a time; it polls every `runner.pollMinutes` (10) minutes.
The four labels it reads and sets must exist on the repository; create them once (#462):
`for l in go running review failed; do gh label create "squad:$l"; done`.

```bash
node tools/squad/runner.mjs --dry-run      # the queue and the limits; claims nothing
node tools/squad/runner.mjs --issue 123    # one labelled issue, then stop
node tools/squad/runner.mjs --once         # one pass over the queue
node tools/squad/runner.mjs                # poll until stopped (Ctrl+C)
```

Per issue it:
1. claims the issue (`squad:go` becomes `squad:running`, read back so two runners never share one);
2. triages it (reject and needs_info are answered on the issue; a sensitive area such as auth, billing, secrets or
   personal data stops it for a person, and so does a plan that edits `.github/`, `tools/squad/` or
   `package.json`, the files that run CI or the runner itself);
3. makes a worktree `<repo>-squad/<n>` beside the repo on a fresh branch `squad/<n>-<slug>` from `origin/main`, and runs `commands.setup` there (#462);
4. plans as JSON, writes the task files and posts the plan on the issue;
5. runs `steps.sh`. A red step runs once more, on the edits it left and with the end of its failure in the task (the check's log, or the message of the hook that refused the commit). When the
   only failure is a listed file nobody touched, that file becomes optional in the second run: the coder changes it or says
   why the step does not need it, and the verifier judges the criteria. Still red,
   the leftovers are discarded and the architect plans the remaining work, once per issue: the green commits stay, and
   the new plan passes the same sensitive-area and control-file checks (#559);
6. runs reviewer and security (an answer with no verdict is asked once more) on the whole change, with the changed files in full and the local files they import (`--context`),
   the issue, the criteria and the findings already dropped in earlier rounds, with the reason (#559). It has the lead-judge keep or drop each finding against the original issue and the plan,
   and turns the kept ones into fix steps of at most three findings, the ones on the same file together (at most `runner.fixRounds` rounds, 2; findings still kept after the last round are listed
   in the draft PR). A finding the squad must not fix is left for a person while the others are fixed: its words name a sensitive area, its fix edits
   `.github/`, `tools/squad/` or `package.json`, or it is a security one whose severity is not clearly `medium` or `low` after the last round. It is posted on
   the issue and comes first in the draft PR with a box to tick; `gate.mjs` answers NOT READY until a person has ticked every box (#559). The box is a reminder for whoever merges, not a permission:
   the author of the pull request and anyone with write access can tick it, so who may merge stays with the branch protection of the repository. The judge
   gets the whole diff and the files the findings name, and answers in one request with no tools. A finding that depends on code
   it was not shown stays open and names up to 3 files: the runner shows them in the same conversation, so the first part is read
   from the provider's cache, and asks once more about the open ones only. It drops again one that repeats an earlier drop without new evidence. A kept finding may name up to 5
   `supportingFiles` the fix must also edit; every path on the fix step's `Files:` line must be a concrete relative
   file (no secrets, directories or links), or the issue stops. A refused judge answer is asked once more, with the reason;
7. runs the verifier, which gives its evidence for each criterion. A HOLD becomes one fix step, limited to the files of the
   plan and of the branch, then review, security and verifier run again; the fix rounds already used still count. A run
   that ends with no verdict is asked once more (#559);
8. pushes, opens a **draft** PR titled as a Conventional Commit (the issue title, with `fix: ` for a `bug` label or `feat: ` when it names no type), runs the gate and comments the result; the label becomes `squad:review`.

Each recovery is posted on the issue and stays inside its budget and minutes. The steps of the new plan get their
own repair each. A fix step or a step of the new plan that is red twice, or a second HOLD, stops the issue. Any stop comments the reason and labels `squad:failed`; the worktree stays for inspection.

**Label the issue `squad:go` again and it goes on from its green commits** (#559). The runner keeps the plan, the tasks,
the dropped findings and the fix rounds already used in the user folder (`squad-runner/state/`). It clears uncommitted edits,
skips the committed steps and runs what is missing. A round of fix steps that stopped halfway is finished first, with the same
steps, before any new review. If you commit one of them by hand, keep its step name, or the resume runs it again. The issue's cost so far still counts against `usdPerIssue`.
It starts over when the title, the text or the `bug` label of the issue changed, when no step was committed, or when you removed the worktree.

A person can release the plan sign-off for one issue with `SQUAD_APPROVE=<issue number>` in the runner's environment (the release is posted on the issue). It does not let the squad fix a sensitive finding: that one is left for a person.

**When GitHub refuses a call** (rate limit, 502 to 504, no connection) the runner waits and tries again, after 5 s, 30 s, 1, 2, 5 and
10 minutes (#559). A refused comment never stops the work: it is posted, in order, before the next one. A refused queue read is
not retried here: polling reads it again at the next poll, and `--issue` or `--once` ends at once. Issues, labels, comments and
pull requests go through the REST API, whose hourly limit is apart from the GraphQL one that `gh issue` and `gh pr` use, so
another program on the same account cannot use it up that way. The gate still reads the pull request with `gh pr`.

Limits are in `squad.json` under `runner`: `usdPerIssue` (3, summed from the ledger before each stage), `minutes` (90),
`fixRounds` (2) and `pollMinutes` (10). A lock in the user folder keeps a second runner out. The maintainer merges.

## The PR steward

One local command reviews and gates the open pull requests: the sequence of the two sections above, for each one.

```bash
node tools/squad/prs.mjs                 # every open pull request
node tools/squad/prs.mjs --pr 300,301    # only these
node tools/squad/prs.mjs --dry-run       # what it would do: head, base, issue tag, output folder, cached or new
```

For each pull request it fetches the head (`pull/<n>/head`) and the base, adds a detached worktree `wt-pr-<n>` in its own folder (below), packs
the review and the security task against the PR's own base (stacked PRs too) with the PR text and the issue it closes
(`Closes #n`) as brief, runs both passes at once (`SQUAD_PACE` from the environment, else `relaxed`), and runs the gate.
An empty, cut or no-verdict answer is run once more; a second failure of the security model sends the security brief to the
reviewer model (§ Pace) only when that is another model. Since #447 both default to the same model, so that fallback is
dropped and security gets two tries (#456). The runs are tagged with the linked issue, else the PR number, so `cost.mjs` sums them.

It prints one table row per PR (head, both verdicts with findings by severity, the gate, the cost), the gate's reasons
for each NOT READY one, and its folder: `squad-prs/` next to the cost ledger (the flow-tower user folder, mode 700), with one
`pr-<n>-<head>-<base>/` per review (a PR moved to another base is reviewed again) (brief, packed tasks, `review.out`, `security.out`) and the worktrees. Changed files up to
40 KB go in full into the tasks, bigger ones (a CHANGELOG) only through the diff, so one big file never pushes the others
out; a file name with a comma, a symlink or another non-regular file is left out of the task with a line saying so, and the
brief lists it under `## Left out of this task` so both passes know the PR holds it. A head that already has both outputs, each with a readable verdict, is not reviewed again unless `--force`, so a repeated
run costs nothing until a PR changes. The worktree is removed at the end, on failure too, unless `--keep`; an existing
`wt-pr-<n>` (or a symlink there) is never touched (that PR is skipped). A PR whose fetched head differs from the head
GitHub reports (a push seconds before) is skipped with `the PR moved, run again`, before any model call; a PR that `gh`
cannot read gets its own error line and the others go on. Run one steward at a time: two at once would race for the same
worktree name.

The passes run from the checkout the steward runs in (its squad.json, its models, its flow-tower CLI for the live
events). `run.mjs` itself takes the event CLI (and the `validate` extra's) only from the checkout it lives in: the
`cli` of a squad.json in any other `--repo` is ignored with `squad.json "cli" ignored: ... (#324)`, and the `.cli` beside
the runner, `FLOW_TOWER_CLI` or PATH is used instead, so no `--repo` can pick code to run on this machine. The rest of
that squad.json still applies, `commands.check` included: a `--loop` pass on a PR's worktree would run the PR's check,
so PR passes are packed one-request reviews from your own checkout. Only `pack.mjs` (the diff) and `gate.mjs` (the
head) look at the PR's worktree, and neither runs its code. The brief carries the PR author's own text (title, body, the linked issue): both passes treat it as data, and a finding
that comes from an instruction in it is checked like any other. It only reads and reviews: it never merges, approves,
comments, pushes or marks a PR ready. The lead reads the
report, checks every finding in the code, keeps or drops it with a reason, writes fix steps, and runs it again.

## Pace: how fast versus how cheap

The maintainer sets the pace; the lead picks the review mode from it. The coder always runs the tool loop: it reads,
writes and runs the check over many steps, which no single request can do.

Reviewer and security answer **in one request with the code packed** by default (#322): on the squad's own review cases
that was as right or better than the tool loop for every model, about 4x faster and cheaper, and the cheap models gave
the JSON verdict the merge gate reads, which in the loop they often replaced with prose. `--loop` keeps the tool loop
for a review that must read files beyond the pack; there too the answer must be the verdict (asked again once, then the
run fails). Any answer without a JSON verdict fails the run (`no-verdict` in the ledger) instead of failing at the gate.

| Pace | When | Reviewer and security | Cost | Wait |
|---|---|---|---|---|
| `now` (default) | the maintainer is waiting | one request with the code packed (`pack.mjs`; `--oneshot` is implied) | full price for one request ($0.0001–0.0011 on #322) | seconds |
| `relaxed` | daytime, no hurry | the same: one request | the same | seconds to minutes |
| `overnight` | work left to run unattended (overnight, a weekend) | `SQUAD_PACE=overnight`: `--batch`, the same request through the OpenRouter Batch API | about half | median minutes, but the first real run sat `in_progress` for 30+ min; cap 24 h |

**In a hurry, also pick faster models** (benchmark and field numbers in the [cost skill reference](https://github.com/JamesMoriartyDecripto/flow-tower/blob/main/skills/flow-tower-costs/reference.md#benchmark-2026-10-11)); the defaults stay, because speed can cost quality:

| Role | Default | Faster | Use the faster one when |
|---|---|---|---|
| Coder | `anthropic/claude-haiku-5.5` (212 s on #126) | `CODER_MODEL=openai/gpt-6-luna` (67 s, but missed the size goal) | the task is simple and mechanical |
| Reviewer | `minimax/minimax-m3.1-flash` (median 32 s, #447) | `meta/muse-ember` (11 s, 5 of 12 defects seen against 7) | the change is small and low-risk |
| Security | `minimax/minimax-m3.1-flash` (median 22 s, #447) | `meta/muse-ember` (10 s, 4 of 12 against 6) | the change does not touch auth, tokens, paths or anything a remote request reaches |

Never batch in a hurry: `now` and `relaxed` never touch the Batch API.

One-request and batch reviews have no tools: the task must hold the code. Build it with `pack.mjs`:

```bash
node tools/squad/pack.mjs --role security --issue 164 --files src/server/enroll.ts,src/server/shared-towers.ts > tasks/164-security.md
node tools/squad/pack.mjs --role reviewer --issue 249 --paths src,examples > tasks/249-review.md
node tools/squad/run.mjs --model minimax/minimax-m3.1-flash --role security --node quality.security --task tasks/164-security.md --issue 164
```

- **DeepSeek 4.1 Flash, the security default until #447, can answer empty in `--oneshot`** (2026-10-13: four of five security passes on #189-#194 returned `empty answer`). Re-run it once; if it is empty again, run the same packed task with the reviewer model and the security brief, and say so in the PR. The same day of #316 it also cut answers in the middle of the JSON: a oneshot or batch answer whose `finish_reason` is present and not `stop` now fails the run (`truncated answer`, ledger outcome `truncated-answer`) instead of passing as a normal one; treat it like an empty answer.
- **The output budget is 64000 tokens, reasoning included** (`max_tokens` in `oneshot.mjs`, #559). At 16000 it cut good reviews: finished ones reach 45000. The budget retry doubles it to 128000, the most Claude models take; you pay only for the tokens written.
- **`--paths a,b` picks what the diff covers** (default: squad.json `review`, or the whole change with `--context`). A change under `examples/` or `docs/`
  needs it, or the reviewer gets an empty diff. Paths are read literally (no globs, no `:(magic)`), and a changed file
  that looks like a secret (`.env*`, `*.pem`, `*.key`, `id_rsa*`...) is left out of the diff and named on stderr.
- **`--context` packs the change with what it depends on** (#559): the diff of the whole change (or of `--paths`), each changed
  file in full, then the tracked local files they import, one step deep. Imports are read for JavaScript and TypeScript
  relative paths only: name any other file the review needs with `--files`. A secret path, a link or a binary file is skipped.
- **A pack holds up to 800 KB** (`--max-kb`, the default in `pack.mjs`, #559): the squad's models read a million tokens. At 200 KB about one recorded review in eleven missed files or part of the diff.
- **Over `--max-kb`, only the full files that do not fit are left out** (#559), and the task names them. The diff is cut only
  when it is too big by itself.
- **Pack with `--base <the PR's base branch>` on a stacked PR**: against `origin/main` the diff holds the whole stack and gets cut, and the reviewer never sees the files of this PR.
- **Not every model has a batch endpoint.** GLM 5.3 FlashX has none on OpenRouter (2026-10-12); DeepSeek 4.1 Flash does.
  `--batch` on such a model prints `has no batch endpoint: falling back to --oneshot (full price)` and runs it as a oneshot.
- **Pick `--oneshot` over the loop** when the diff is big: on #164 the security loop timed out three times on the 180 s
  per-call cap it had then, as its context grew, while one request with the code embedded answered in 2.5 minutes for $0.011.
- **A one-request review sees only what you packed.** It cannot follow a call into a file you left out, so pack every
  file the change touches and, for security, the guards it relies on. When it finds something, verify it in the code
  before acting: on #164 two of five security findings did not apply.
- **Ctrl-C while a batch waits** deletes the batch before the runner exits; a failed poll is retried twice, then the run
  fails instead of waiting out the 12 h deadline.
- **The Batch API keeps inputs and results up to 30 days** unless deleted. The runner always deletes the batch after
  reading it, and only this public repo's diffs go through it, never a task that holds a secret.
- The ledger line records `mode` (`loop`, `oneshot`, `batch`), so `cost.mjs` shows what each pace cost.

## Field findings (#322: a fresh project and 540 benchmark runs)

- A review the gate cannot read is a failed review: cheap models in the tool loop answered a report ending in
  `Known gaps:` (what the loop's system prompt asked every role for) instead of the task's JSON verdict, so the gate
  could never say READY. One request is now the default, and the loop asks reviewer and security for the verdict.
- A model that passes every task tells you nothing: the first coder set (3 plain tasks) was 12/12 for all 7 models;
  the hard set (a CSV parser, locale formatting, a promotion rule) still was. Rank coders on a field task too.
- Security models differ on false alarms, not on finding the planted bug, and a false alarm blocks the gate like a real
  finding. Score clean diffs as hard as vulnerable ones, and check a "clean" case before calling the models wrong:
  one was a real missing ownership check.

## Field findings (#75)

- One or two items per task: the Flash coder burned its step cap on multi-item files.
- Refuse probe and scratch files at the tool: the coder left them despite the prompt. Use a real test file.
- Give it a delete tool, or it replaces a file it was told to remove with an empty placeholder.
- Let it dry-run `examples/*/scripts/*.mjs` with the key stripped, or it cannot verify a script at all.
- Fail the chain on a coder failure: a green check on unchanged code is not a done step.
- One commit per green step, per-path staging, never `git add -A` over the whole tree.

## Field findings (#176: 60+ steps on #164, #165, #169, #65)

- Green is not done: check the task's `Files:` against the diff (above), and read the coder's known gaps.
- Big context goes oneshot: a tool loop whose context keeps growing times out; pack the code and send one request
  (`pack.mjs` + `--oneshot`, § Pace).
- Code passed to Playwright's `page.evaluate` runs as plain JS: a coder wrote `querySelectorAll<HTMLElement>(…)`, which
  ran as a comparison. The coder's system prompt says so.
- Prefix the CSS classes of a printed document (`doc-summary`, not `summary`): one bare class styled a page-breaking
  section and a table cell, giving one table row per page.
- The lead looks at rendered output after every UI or print step (Playwright screenshots, `pdftoppm` pages): most real
  bugs on #65 were visible only there, never in a green check.

## Cost

Field trial #126, four coders on one task. Coder: Haiku 5.5 took 11 steps for $0.016 (DeepSeek Flash: 36 steps, $0.048).
Reviewer: GLM FlashX took 3 steps for $0.007 (DeepSeek: 16 steps, $0.058). The run reports its own total at `finish`
and the cache hit rate; method and older figures: [skills/flow-tower-costs/reference.md](https://github.com/JamesMoriartyDecripto/flow-tower/blob/main/skills/flow-tower-costs/reference.md).

## Cost per issue

Every run (coder, reviewer, security, failed runs too) appends one line to `~/.config/flow-tower/squad-costs.jsonl`
(`SQUAD_LEDGER` overrides the path). The run is tagged with `--issue <n>`, or with the number in the branch name.
Housekeeping (#357): `steps.sh` deletes its output folder after ALL GREEN; a RED run keeps it for the logs, and folders of your own older than 7 days are removed at the next start. `run.mjs` keeps the newest 200 role logs (`squad-logs/<role>-<ms>.log` beside the cost ledger, #453; logs older runs left in `tools/squad/` can be deleted) and any under 14 days, and deletes the rest when it starts. The cost ledger in the user folder is never pruned.

`steps.sh` adds a `Squad-Cost: $0.0123` trailer to each step commit. To see an issue's total:

```bash
node tools/squad/cost.mjs 156          # Markdown block; --json for the raw summary
```

The lead posts that table on the issue when it closes.

## Run records (off by default)

The ledger says what a run cost. To keep what it did and why, set `"tracing": true` in `config.json` of the user folder
(`~/.config/flow-tower`, or `FLOW_TOWER_HOME`). From then on every run writes to `runs.db` beside the cost ledger, on this
machine only: nothing is sent to a hub, and nothing goes in the repository.

| Table | One row is |
|---|---|
| `runs` | one agent run: `source`, `tower` (the tower whose jobs these are), `project`, `job` (the issue), `phase` (the step), `agent` (the role), model, node, commit, `parent_id` (the run that started it), `config_hash` (same model, instructions and tools: same hash), start, end, outcome, cost, tokens |
| `events` | one thing that happened, with start and end: `input`, `call` (a model request), `tool`, `report`, `finding`, `check`, `commit`, `gate`, `decision` |
| `texts` | one distinct long text (a prompt, an answer, a tool result), stored once and pointed to by the events |

The words are not the squad's, so another system can write the same rows under its own `source`. In a machine with Flow Tower it does so with `flow-tower record`.

What became of each objection is recorded by hand, or by the unattended lead for its own runs:

```bash
node tools/squad/decide.mjs --issue 12                     # objections without an outcome
node tools/squad/decide.mjs --issue 12 --finding <id> --outcome fixed --commit HEAD --reason "…"
```

An open objection with the same quote, in the same file, as one already dropped in the issue shows that one, where it was
and its reason (`same quote as <id> at <file:line>, dropped: …`). Look at what is new before you drop it again: of 172 such repeats 11 were real (#593).

`fixed` needs the commit; `dropped` and `postponed` need only the reason. Nothing recorded means unknown, never fixed, and the
merge gate does not look at it.

- **Privacy.** The file is owner-only (0600). Known kinds of keys and the home folder's name are taken out before writing
  (`redact.mjs`), but no filter knows every secret: treat the file as private.
- **How long.** Texts go 14 days after their last use, rows after 395 days. This happens when the file is next opened.
- **Never in the way.** A write that fails is skipped with one line on stderr, and the run goes on. A Node without
  `node:sqlite` (before 22.13) runs with tracing off. Off again: set the key to `false`; to erase everything, delete `runs.db`,
  `runs.db-wal` and `runs.db-shm`.

To see a job, open the viewer: the tabs **Trace** and **Analysis** appear once something is recorded. In flow-tower:
[docs/trace.md](https://github.com/JamesMoriartyDecripto/flow-tower/blob/main/docs/trace.md).

`SQUAD_PARENT_RUN=<run id>` names the run that started this one, for a system that nests agents.

## Where else to look

- In flow-tower: [`src/server/plugin.ts`](https://github.com/JamesMoriartyDecripto/flow-tower/blob/main/src/server/plugin.ts) and [`src/core/secrets.ts`](https://github.com/JamesMoriartyDecripto/flow-tower/blob/main/src/core/secrets.ts), how the key file and the user folder are found and guarded.
- `bin/flow-tower.js emit`: the event CLI `ev.sh` calls (never fails, never blocks long).
- `examples/dev-squad`: the canonical Dev Squad tower, distributed by init; it models these scripts.
