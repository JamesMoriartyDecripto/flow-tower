# Getting started

From the install to your own towers: the **one home of the local install steps** (npm or a clone), copying a
starter tower (copied only the YAML and `validate` warns about missing files: `root:`), validating (in CI: `--json`)
and how to try a tower live without wiring an agent (`npm run simulate`). Instead: a shared server for several
machines in [command-center.md](command-center.md); a tower from code in [generate-a-tower.md](generate-a-tower.md).

Requirements: **Node 22.13 or newer** (`node -v`) and a browser.

```bash
npm install -g flow-tower    # the flow-tower command, in every folder
flow-tower dev-squad         # opens an example by its name
```

`npx flow-tower <command>` runs it without installing. That copy is temporary, so `install-skill`, `hooks install`,
`service install` and `squad init`, which write files that point to Flow Tower, ask you to install it first.

PDFs (`export --pdf`, `report`) also need Playwright and its browser:
`npm install -g @playwright/test`, then `npx playwright install chromium`.

### From a clone

To change Flow Tower, to use the scripts of the repository (`npm run dev`, `npm run simulate`), or to follow `main`. It
needs git.

```bash
git clone https://github.com/JamesMoriartyDecripto/flow-tower.git
cd flow-tower && npm install
npm link               # the flow-tower command, in every folder
npm run dev            # the examples gallery on http://127.0.0.1:5317
```

### The flow-tower command

`npm install -g flow-tower` puts `flow-tower` on your `PATH` on Linux, macOS and Windows; `npm uninstall -g flow-tower`
removes it. In a clone, `npm link` does the same and points at the clone, so an update of the clone updates the
command; `npm unlink -g flow-tower` removes it.

A tower opens by path or by name, from any folder:

```bash
flow-tower ~/my-project/tower      # a path: a file, or a folder with towers
flow-tower dev-squad               # a name: your library first, then the examples
flow-tower validate rag-bot        # serve, validate, audit and export --pdf take names too
```

`flow-tower library list` and `flow-tower copy --list` show the names. A path that exists always wins over a
name, and two towers of your library with the same name are printed, never guessed.

`flow-tower --help` lists the commands, `flow-tower <command> --help` shows the examples and parameters of one, and
`flow-tower help` opens the full manual.

### Running servers

A tower stays open until you press Ctrl+C in its terminal. From any other one:

```bash
flow-tower ps              # port, start time and towers of each running server (--json for scripts)
flow-tower stop            # the only one; with more than one it stops none and lists them
flow-tower stop 5318       # the one on this port
flow-tower stop --all      # all of them
```

`stop` ends a server only after the server itself has confirmed who it is. One it cannot check is named and left
alone, and `stop` exits 1 when that is the one you asked for: another program on that port, a server started before
this version, or one that runs with `--ingest-only` or on a network address. Stop those from their own terminal.
A server kept running by `flow-tower service` may be started again by the system: `flow-tower service uninstall` ends it.

### If the command does not work

- **`EACCES` on `npm install -g` or `npm link`:** your Node belongs to the system. Do not use `sudo`: install Node with a version
  manager, or give npm a folder of yours ([npm's guide](https://docs.npmjs.com/resolving-eacces-permissions-errors-when-installing-packages-globally)).
- **`flow-tower` not found after the install:** the folder printed by `npm prefix -g` (its `bin` folder on Linux
  and macOS) is not on your `PATH`. With a version manager, install it (or run `npm link`) again after you change Node version.
- Without the command, `node <clone>/bin/flow-tower.js` takes the same arguments.

## 1. Copy one tower and use it

The quickest path: take one example, put it in your own project, open it.

```bash
flow-tower copy single-agent ~/my-project/tower               # copies the whole folder, not only the YAML
flow-tower validate ~/my-project/tower                        # 0 errors, 0 warnings
flow-tower ~/my-project/tower                                 # opens it in the browser
```

Or `flow-tower copy <example> [dest]` (`copy --list` lists them): it copies the folder, validates it and prints the next steps; the [use-example skill](../skills/flow-tower-use-example/SKILL.md) walks an agent through it.

**Best ones to copy:** the [starters](../examples/starters) (one short file each: `single-agent`,
`rag-bot`, `pr-reviewer`, `voice-assistant`), or the preset in [examples/README.md](../examples/README.md)
closest to your pattern.

**File references.** Paths in a tower are relative to its `root:` (default: the tower file's folder),
and every referenced file must stay inside the *project*: the git repository holding the tower, or the
folder you opened. Copy the whole example folder and its prompts and scripts come along. Copy only the
YAML and `validate` tells you what is missing, for example with `starters/rag-bot`:

```
warning  ingest.chunk    file not found: ingest.py
warning  answer.retrieve file not found: answer.py
error    answer.writer   prompt file not found: prompts/answer.md
```

Fix each one by pointing it at your own file, or by dropping what you do not need:

```yaml
- { id: chunk, type: process, label: Chunk by heading, files: [src/ingest.py] }  # your file
prompt: { text: "Answer from the retrieved chunks only." }                        # inline, no file
```

If the tower lives in a subfolder but references the whole repo, set `root: ..` (it may not leave the
project). Then adapt names, layers and nodes to your system.

**Try it live without wiring anything.** With the tower open, run the simulator against it:

```bash
cd ~/flow-tower && npm run simulate -- single-agent   # from a clone: part of the tower's name or file; Ctrl-C to stop
# a tower on another port: npm run simulate -- single-agent --url http://127.0.0.1:5318
```

## 2. Write one from scratch

`node bin/flow-tower.js init my-agent.tower.yaml` writes a starter. Or start from this one (it validates
with 0 errors and 0 warnings):

```yaml
version: 1
name: Support Bot
agents:
  bot: { model: claude-sonnet-5-5, tools: [search_docs] }
layers:
  - id: loop
    title: Agent Loop
    nodes:
      - { id: ask, type: entry, label: Customer question }
      - { id: bot, agent: bot, label: Support agent }
      - { id: ok, type: decision, label: Answered? }
      - { id: reply, type: output, label: Reply }
      - { id: human, type: human, label: Hand to a human }
    edges:
      - ask -> bot
      - bot -> ok
      - "ok -> reply: yes"
      - "ok -> human: no"
  - id: tools
    title: Tools
    nodes:
      - { id: search_docs, type: tool, label: Search help docs }
links:
  - loop.bot -> tools.search_docs [call]
```

Labels show 18 characters on a card: put details in `description`. Which layers, nodes and edges to
use: [what-goes-where.md](what-goes-where.md). Every field: [schema.md](schema.md). Quote edge shorthand
that has a label (`"a -> b: label"`).

Validate after every edit (also good in CI):

```bash
node bin/flow-tower.js validate path/to/my-agent.tower.yaml --json
```

The open tower reloads when you save the YAML or any file it references.

Without a GPU (software WebGL, such as a VM) the 3D view starts in eco quality; pick another quality in Settings to override it.

## 3. Generate one from a codebase

Let your coding agent read the code and write the tower: `node bin/flow-tower.js install-skill`
(Claude Code by default; `--target codex|pi|hermes|cursor|agents`), then ask it to "map this project as a
flow tower". The procedure is in [generate-a-tower.md](generate-a-tower.md).

## 4. Make it live

Point your agent's hooks at the local server and the nodes light up as it works:

- Claude Code, Agent SDK, Codex, Pi, Hermes: [realtime.md § Sources](realtime.md#sources)
- your own scripts and loops: [realtime.md § Any other agent](realtime.md#any-other-agent)
- tokens and cost per node: [realtime.md § Tokens and cost](realtime.md#tokens-and-cost-opentelemetry)
- events map to nodes by agent and tool names: [realtime.md § Matching](realtime.md#matching-events-to-nodes)

## The dev squad on your project

The squad that writes this repo's code (a cheap coder, a reviewer and a security auditor from three model
families, your coding agent as the lead) runs on any git project with an [OpenRouter](https://openrouter.ai) key:

```bash
flow-tower squad init ~/my-project     # copies the runner into tools/squad/, detects squad.json
flow-tower squad key                   # your OpenRouter key, hidden input, kept in the user folder
flow-tower install-skill               # the flow-tower-squad skill for your agent
git -C ~/my-project add tools/squad .gitignore && git -C ~/my-project commit -m "chore: add the dev squad"
```

Check `tools/squad/squad.json` (the check command, the folders the coder may write) and commit it with the runner:
each worktree reads it from its branch. Then ask your agent to work an issue with the squad. How the lead splits the work, runs the steps and verifies: the
[flow-tower-squad skill](../skills/flow-tower-squad/SKILL.md); the runner and squad.json: [tools/squad](../tools/squad/README.md).
`squad init --force` refreshes the runner after a flow-tower update and keeps your squad.json.

## Your own library

Your towers live in your own projects, never inside the flow-tower checkout or under `examples/` (the
server warns, `copy` warns). Keep their paths in one list, `library` in your user folder's `config.json`:

```bash
flow-tower library add ~/my-project/tower   # a *.tower.yaml or a folder
flow-tower library list                     # `remove <path>` drops one
flow-tower library                          # serve your towers: MINE badges; --with-examples adds EXAMPLE ones
```

A tower in your library also opens by its folder or file name: `flow-tower tower`.

Contributing a tower back goes through the [contribute skill](../skills/flow-tower-contribute/SKILL.md).

## Updating

```bash
flow-tower update           # shows the new version and the command, and runs it after your yes
flow-tower update --check   # only looks; --json for a script or an agent
flow-tower version          # the version you have
```

In a clone it stops when git cannot read it, when there are uncommitted changes or when the branch is not `main`. Without a terminal it never updates: it
prints the command. Inside a project, or with npx, it prints the command to use there, for npm, pnpm, yarn or bun. When it cannot tell who installed the
copy, such as a pnpm global install, it says so and runs nothing. After an update it names the installed
skills that differ from the new version; `flow-tower install-skill` replaces them, edits included. Exit codes: 0 up to date
or updated, 1 refused or failed, 2 GitHub did not answer, 3 a newer release that was not installed.

The server checks GitHub for a newer release once a day (nothing about you is sent); a release shows in
the top bar as a small `↑ vX.Y.Z` link to its notes. **Settings** (`,`) › **Updates** shows the installed
version, when the last check ran, a **Check for updates** button to ask right now, and the exact command to
run (`npm install -g flow-tower@latest`, or git pull and npm install in a clone) with a **Copy** button. Turn the daily check off
with `FLOW_TOWER_NO_UPDATE_CHECK=1` (or `--no-update-check`); `flow-tower update` still asks. A remote viewer of a shared hub never sees
the command, since it may hold a path of this machine.

## Where your data lives

Your settings, keys, tokens and history live in your user folder, `~/.config/flow-tower` (or
`FLOW_TOWER_HOME`), never in the repo or in your towers. See the README,
[Where your data lives](voice.md#where-your-data-lives).
