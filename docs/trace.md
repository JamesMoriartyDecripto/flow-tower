# Trace and Analysis: what a job did

Two workspaces beside the classic tower. **Trace** shows what one recorded job did, step by step, from its phases down to the raw prompts. **Analysis** shows where its time and money went, how its reviews ended and what went wrong. Everything on screen is computed by code from the records; no model writes or judges any of it.

## Turn it on

They work for every tower. **Tower** is how it is made, **Trace** how it ran, **Analysis** what to improve in it and in its code.

Recording is off by default. Set `"tracing": true` in `config.json` of the user folder (`~/.config/flow-tower`, or `FLOW_TOWER_HOME`). The runs then go to `runs.db` in the same folder. The tabs **Tower · Trace · Analysis** appear in the top bar once a job is recorded, or once a timeline file is open (Settings › Open a timeline file).

A job is all the runs of one source, project and task. Each record names its tower. The [flow-tower-trace skill](../skills/flow-tower-trace/SKILL.md) guides the whole setup.

| What runs the tower | How its runs are recorded |
|---|---|
| The [dev squad](../tools/squad/README.md#run-records-off-by-default) | By itself, at every run, under the `tower` of `squad.json`, or `SQUAD_TOWER` when it is set |
| Claude Code | `flow-tower record claude-code <session.jsonl> --tower <tower>` |
| Codex, Pi | `flow-tower record codex <session.jsonl> --tower <tower>`, `record pi …` |
| Hermes | `flow-tower record hermes <session id> --tower <tower>` |
| Any other system | `flow-tower record rows <file.json>` |

A job recorded again replaces the one before: nothing is doubled.

### Record a session

Each program keeps its sessions on this machine, and the command reads one. No server and no hooks are needed, and past sessions work too.

| Program | Where a session is | Subagents | Tokens | Cost |
|---|---|---|---|---|
| Claude Code | `~/.claude/projects/<project folder, with dashes>/<session>.jsonl` | found by themselves | of each request | not there |
| Codex | `~/.codex/sessions/<year>/<month>/<day>/rollout-….jsonl` | found by themselves; the task given to one is encrypted, so its prompt is not recorded | of each response | not there |
| Pi | `~/.pi/agent/sessions/<project folder>/<time>_<id>.jsonl` | found by themselves, in the folder named after the session | of each request | the provider's own; Pi's estimate is left out |
| Hermes | `state.db` in `~/.hermes`, or `HERMES_HOME`, opened read only; the command takes the id of the session | found by themselves | only when the session has one turn: Hermes keeps one total for the session | the actual one, for the same sessions; its estimate is left out |

A figure that is not there stays empty and is never guessed or counted as 0. A request that failed and was not counted does not hide the others of its turn. The command names what is missing: `not in the session: cost`.

- **One session is one job**: a run for each turn of the main agent, called `main`, and of each subagent, with its prompt, its requests, its tool calls and its report.
- **The node** of a run is the first one in the tower that matches its agent, by the same rules as the live events (`match: ["agent:main"]`, or the node's id, label or agent). The command names the agents that have none: they are in Trace, without **Show in the tower**.
- **The project** is the git repository the session worked in, also from a sub-folder or a worktree. When it is not the project of the tower, the job is under "Recorded in other projects".
- **Checks and reviews** are in none of them, so they stay empty.
- **How it ended** is not there either, so you say it: `--delivered "The report is with the client"`, or `--failed "The source was offline"`. Without it Analysis says that the end is not recorded. Recording the session again replaces it: say it again.
- **Your own time is not a delay**: a pause that ends with your next request is not in the advice to start sooner.
- **Texts older than 14 days** are deleted the next time something is recorded: an old session keeps its events and figures, without its prompts and results.
- The formats are the programs' own and can change: what the command does not know is skipped. They were read with Codex 0.180 and version 3 of Pi's sessions.

### Record your own system

`flow-tower record rows <file.json>`, or `-` to read from stdin. The whole file is checked before anything is written.

```json
{ "jobs": [ {
  "source": "my-agent", "project": "my-project", "tower": "My tower", "job": "case-12",
  "runs": [ { "id": "case-12/1", "agent": "researcher", "node": "work.researcher", "phase": "search", "model": "model-a",
              "started": 1893492000000, "ended": 1893492060000, "outcome": "finish", "cost": 0.02 } ],
  "events": [ { "id": "case-12/1#0", "runId": "case-12/1", "kind": "tool", "name": "save_file", "status": "ok",
                "started": 1893492010000, "ended": 1893492011000, "data": { "target": "report.md", "tone": "edit" } } ]
} ] }
```

| Row | Fields |
|---|---|
| job | `source` (the system), `job` and `tower` (the `name` of the tower); `project` can be left out |
| run | `id`, `agent`, `started`; and when known `node` (`layer.node`), `phase`, `model`, `parentId`, `ended`, `outcome`, `mode`, `cost` in dollars, `promptTokens`, `cachedTokens`, `outputTokens` |
| event | `id`, `kind`, `started`, `ended`; and when known `runId`, `name`, `status` (`ok` or `error`), `data`, `input`, `output` |

Times are milliseconds. An `id` is unique in the whole store: start it with the job. `outcome` is `finish` for a run that ended well; any other word shows it as failed, and a run without an end counts as failed after an hour. The kinds are `input`, `call` (a model request), `tool`, `report`, `finding`, `check`, `commit`, `gate`, `merge`, `decision`, `outcome`, and `issue` with `data.title` for the title of the job. An `outcome` says how the job ended: no `runId`, a `name` with the sentence to show, and `status` `ok` or `error`, both required. An `input` with `"data": { "who": "person" }` was asked by a person, so the pause before it is not a delay. A tool that changes files says `"tone": "edit"`, one that checks says `"check"`. Leave out what you do not know. The source `dev-squad` belongs to the squad and is refused.

## The tower says how it is read

Trace and Analysis know no agent by name. They read three things:

| What | From |
|---|---|
| The phase of a run: Plan, Build, Review, Fix | The [`stage`](schema.md) of its node, or of the node's agent: `plan`, `work` or `review`. Without it, a node whose role is a review is `review` and any other is `work`. A run that gave a verdict or an objection is always a review, and a `plan` run that starts after the work has begun counts as work |
| How the job ended | The last `outcome`, merge or passed gate of the job, unless a check failed, a review asked for changes or a file was edited after it. Without one: a gate that said no, then the last checks and reviews, then a last run that did not finish |
| The order of the roles in the time bar | The person, then the agents as they started, then the scripts |

The stage is read when the job is opened, so a stage added to the tower today also groups the jobs of yesterday. It needs the run's `node`.

## Which jobs you see

Trace and Analysis show the jobs of **the tower on screen**, and of the towers it is nested in. The newest opens by itself; the others are in the list over the time bar. A job belongs to a tower when it names it.

- **Other projects.** Jobs that name the same tower but ran in another project folder are listed apart, and never open by themselves.
- **Nothing recorded.** A tower without jobs says so. It never shows the job of another one.
- **Another tower.** Opening it closes the job.

## Trace

- **The time tower.** One floor per phase, in order. A column is a model run, one slab per tool call: read or search, edit or write, check, failed; a review with a verdict has one per objection. Small blocks are script steps, such as checks and commits. Hover for its phase, name, agent and time; click to open it. The blocks and the phases of the time bar say the same on hover.
- **The time bar.** One row per role, with the phases over it. Pauses are compressed and hatched. Drag the two grips to choose a range, drag a box to select events, scroll to zoom, click a role to hide it (Shift + click: only that role). Red marks are problems: runs that did not finish, reviews that asked for changes, high-severity objections.
- **The details.** The job, one phase, or one event: duration, cost, tokens, tool calls in order, files edited, objections and what became of them, and under **Raw** the prompt, each tool call and its answer. JSON is shown as YAML, which keeps the lines of a document inside it; **Show the exact text** gives the text as it was recorded. **Show in the tower** selects the node that did the work, when the open tower has it.

The range, the hidden roles and the search apply everywhere: the tower, the details and the analysis follow the bar.

## Analysis

One page of charts, all open. Each has a question as its title, and answers it for the events in view. Every figure and every sentence comes from fixed rules over the records, with no model involved.

**At the top**, how the job ended: *Delivered* when a merge or a good outcome is recorded, or when only reviews are and they all approved, *Ready to merge* when the gate passed, *Checks passed* when only the checks did, or what stopped it. A file edited after the last approval, the gate, the merge or a recorded good outcome makes it *Not ready yet*: nobody has looked at that change. The last of them decides, so a new gate or merge after the edit settles it. Only edit tools are seen (`"tone": "edit"` in your own rows), not a shell command that writes a file. Beside it, what to improve first, with what it cost and a link to the node in the tower. Then up to five figures. Cost, duration and finished runs are set against the usual one, the middle value of the earlier jobs of the same tower and system, when there are enough. Answers cut short and objections appear only when they are recorded.

| Section | Questions |
|---|---|
| Time | What happened, and what held it up? One lane per agent, the automatic checks, the time with nothing running, the money spent so far |
| Money | Where did the money go? From the agent to the phase to how the run ended. Why were answers cut short? Each try against its limit |
| Reviews | Did the reviews help? Who raised each objection, how serious it was, how it ended. What did each round give, and for how much? |
| Work | The runs that cost the most, the tools and their failures, the files that kept coming back |
| Models | How the context grew, how fast each model wrote |
| After them | Where the time of the runs went, what was read again, what went well and wrong |
| All the data | Every event, every call and tool, or the parts of the tower, to sort; the first two can be searched |

The buttons at the top go to a section. A chart with nothing to show is not there. An agent keeps its colour in the whole page.

**Click** a bar, a band, a circle or a line of text to select its events in the time bar: the page stays as it is, with a line at the top to open one of them, see them in Trace, or clear the selection. The name of a file searches for it, the name of a node opens it in the tower.

The page follows the range, the hidden roles and the search of the time bar, except how the job ended, which speaks of the whole job. It follows the browser's zoom, and goes from two columns to one as its frame gets narrower.

### As a PDF

**PDF**, at the top of Analysis, downloads the page on white A4 sheets, to send to someone who does not have Flow Tower. It holds the charts and figures on screen, for the same range, hidden roles and search. When that is only part of the job, the first page says which part.

- **Left out**: prompts, answers, tool results, check logs and All the data. File names, reports, objections and the text of your search can appear, so read it before you send it outside the team.
- **On paper a chart can hold less**: the files chart shows the last phases that fit the sheet, and says how many it leaves out.
- **It is printed by this server**, for this machine only and one PDF at a time. It needs the browser of `npx playwright install chromium`; without one, **Print view** opens the same pages with the browser's print dialog.
- **A job opened from a `.tower` file** always uses the print dialog, in a new tab. It passes from tab to tab inside the browser, and the server gets nothing.

## The jobs of a tower together, from the terminal

Analysis shows one job. `flow-tower analysis <tower>` reads the recent jobs of a tower together, for a person at a terminal or an agent that has to improve the tower. Endings, node figures and advice come from the same rules:

```bash
flow-tower analysis dev-squad                       # the last 20 jobs of each source
flow-tower analysis dev-squad --last 100 --json     # up to 500
flow-tower analysis dev-squad --since 2026-12-18    # the jobs before that day beside those from that day on
```

It takes the jobs with at least one run that name this tower, from every project together, and says how many older ones it did not read. For each source it gives how the jobs ended, the usual time, cost, runs and share of runs that finished, one line for each node, and the advice with the number of jobs it comes back in. A `+` after a cost means that some runs did not record theirs.

With `--since` it adds what changed: the usual figures, the nodes, and the advice that is gone, new or still there.

- **The date.** A day alone starts at midnight on your clock; add the time (`2026-12-18T15:30`) when jobs ran on the day of the change. A job that ran across that moment is on neither side.
- **Few jobs.** A figure known in fewer than three jobs on a side is shown without a word on it, and so is the advice for a node that ran in fewer than three.
- **The words** are only *less* (under two thirds), *more* (over one and a half times) and *about the same*: finished runs that go from 100% to 75% are still *about the same*, so read the figures too. Whether a change is better is for you to say.
- **Names.** A run keeps the node it was recorded with, and a job the tower. After a node is renamed or moved, its old and new names are two nodes; after the tower is renamed, its older jobs are not found.

It only reads, also with the recording off, and prints no prompt, answer, title or tool result. The [flow-tower-optimize skill](../skills/flow-tower-optimize/SKILL.md) uses it as evidence.

## Keys

| Key | Action |
|---|---|
| **Shift + 1 / 2 / 3** | Tower / Trace / Analysis |
| **← →**, **↑ ↓** | Previous / next event, previous / next phase |
| **Space**, **Home** | Replay or pause, the whole job without filters |
| **N** | Next problem |
| **I**, **O**, **F** | Start the range at the open event, end it there, only its phase |
| **Z** | Shrink the frames to icons, or restore them |
| **/**, **Esc** | Search events, go back one level |

### Replay

Replay plays what is selected, and stops at its end:

| Selected | The button says | What plays |
|---|---|---|
| Nothing | Replay | The visible range |
| A phase; more with Shift | Replay phase | From its start to its end |
| An event | Replay event | That event |
| Several events, with Ctrl or a box | Replay 3 events | Each in its turn, without the time between them |

The amber line says where the replay starts. Drag its handle on the ruler, or click the ruler, to start somewhere else; with the keyboard, focus the handle and use the arrows, Page Up, Page Down, Home and End. A double click puts it back. A start outside the selection plays from there to the end of the visible range. **Esc** ends the selection and lights the whole tower again.

The panel on the right says what is happening at that moment: who is working, on which call, how many calls and what cost so far, then every call as it ends. **All**, **Calls** and **Errors** choose the lines. A click on a line stops the replay there and shows, in the details, what was asked and what came back. With **Stop at errors** the replay stops at each error and opens it; press Replay to go on. Jobs rebuilt from old logs have no times for their single calls, so the feed shows only when each run starts and ends.

The edges of the details, of the replay panel and of the time bar can be dragged, or moved with the arrow keys; a double click gives the usual size. Under 900 px of width or 520 px of height one frame is open at a time.

## Save a job as a file

**Share**, on the time bar of Trace and Analysis, saves the whole job as one `.tower` file, compressed, to keep or to hand to a teammate. They open it from the same button, from Settings, or by dropping it on the page. It stays in that page's memory: nothing goes to a server.

The file names its tower. When that tower is in the library, the viewer opens it and shows the job there. When it is not, or the file names none, the job opens alone and the panel says so; it closes when you go back to the tower, and **Share** keeps it in a list.

| Choice | Holds |
|---|---|
| Save without prompts | Phases, events, times, costs, file names, reports, objections and script notes. No prompts, no tool results, no check logs |
| Save everything | The same, with prompts, answers and tool results still kept on this machine |

Known kinds of keys and the home folder's name are taken out of both, but no filter knows every secret, and prompts hold source code. Read a file before you send it outside the team. A `.tower` file is data, not a tower: the towers you draw are `*.tower.yaml`.

An opened file is treated as untrusted: size limits before and after unpacking, every field checked, unknown fields dropped, links only to `http` and `https`, and its texts are never mixed with those of your own jobs.

## Privacy

- The records are readable only from this machine. A remote viewer of a hub and another website are refused, and nothing is sent to a hub.
- The server opens the file read-only. Prompts and tool results are deleted 14 days after their last use, rows after 395 days.
- To erase everything, delete `runs.db`, `runs.db-wal` and `runs.db-shm` in the user folder.

## When something is missing

- **No node in the tower for an agent**: give a node `match: ["agent:<name>"]` and record the session again.
- **No tabs**: nothing is recorded yet, `tracing` is off, or Node is older than 22.13 (no `node:sqlite`).
- **"This one is gone"** under Raw: the text passed its 14 days. The event stays.
- **"Rebuilt from logs"**: the job was imported from older logs, so single calls have no time and long results are cut.
- **A job that is still running** does not refresh by itself: reload the page to see what was recorded since.
