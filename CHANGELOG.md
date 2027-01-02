# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) · Versioning: [SemVer](https://semver.org/).

## [Unreleased]

## [0.26.0] - 2027-01-02

### Added

- Any tower can record how it ran, not only the dev squad (#588). `flow-tower record claude-code <session.jsonl> --tower <tower>` reads the log Claude Code keeps of a session, past ones included, with its subagents, and ties each run to its node; `flow-tower record rows <file>` takes the runs of any other system. A job recorded again is replaced. The cost of a Claude Code session is not in its log, so it stays empty.
- `flow-tower record codex`, `record pi` and `record hermes` do the same for the sessions of Codex, Pi and Hermes (#588). What a program does not keep, such as the cost in Codex, stays empty and the command says so; the estimates of Pi and Hermes are left out.
- A tower says how its jobs are read (#588): `stage: plan | work | review` on a node or an agent sets the phase of its runs in Trace and Analysis, for past jobs too. A job can say how it ended, with an `outcome` row, or `--delivered` and `--failed` for a recorded session.
- `flow-tower analysis <tower>` gives the figures of the recent recorded jobs of a tower, together, in the terminal, node by node, with the advice that comes back most (#588). `--since <date>` puts the jobs before a change beside those after it, `--json` is for an agent. The skill `flow-tower-optimize` uses it as evidence.
- The skill `flow-tower-trace`: turn the recording on, tie the runs to a tower, check them, read them, improve the tower (#588).
- The list of open review objections of the squad says when an objection with the same quote was already dropped in that issue, where and why (#593). The reviewers are not told: on nine recorded reviews that made them miss real defects.
- `flow-tower update` looks for a newer release and installs it after your yes, in a global install or a clone; `--check` only looks, `--json` is for scripts and agents, and without a terminal nothing is ever installed (#595). It also names the installed skills that differ from the version you have. `flow-tower version` prints the version.
- By voice you go into the sub-tower of a node, selected or named, in Italian and English (#598): "entra nella sottotorre di questo nodo", "entra nel nodo ebook", "enter the sub-tower of ebook". The decision model and the voice agent can do it too.

### Changed

- Trace and Analysis no longer know the dev squad's agents by name (#588): the phases come from the tower, and the rows of the time bar follow the order in which the agents started. A squad tower installed before this version needs `stage: plan` on its triage, architect and researcher and `stage: review` on its tester and `stage: work` on its lead judge to show them as before.
- Analysis no longer calls the time before a person's next request a delay (#588).
- Analysis says *Not ready yet* when a file was edited after the last approval, the gate, the merge or a recorded good outcome (#588). Before, such a job still read as approved.

### Fixed

- The commands inside the installed skills run also when Flow Tower is in a folder with a space in its name, and the commands printed on Windows use quotes that cmd.exe reads (#595). Run `flow-tower install-skill` again to fix skills installed from such a folder.
- The 3D view draws arrows, maths symbols, Greek, Cyrillic and every accented Latin letter without the internet, from a font inside the package (#208). Before, they were fetched from cdn.jsdelivr.net and were missing offline.
- The review pack of the squad leaves out the pull requests already merged when the local `main` is behind `origin/main` (#554).
- The test suite no longer opens a browser window or starts a server on port 5317 (#596).
- By voice, "e-book" and "ebook" are the same name, as for any word that starts with a letter and a hyphen (#598).

## [0.25.0] - 2026-12-30

### Added

- Flow Tower on npm (#11): `npm install -g flow-tower` gives the `flow-tower` command without a clone, and `npx flow-tower <command>` tries it without installing. The package has the examples, the skills and the squad, so `copy`, `install-skill` and `squad init` work from it. PDFs need Playwright installed beside it, and the command says so. Every GitHub release is staged on npm with the same number, from a workflow that holds no npm token, and goes public when the maintainer approves it.
- The Analysis of a job as a PDF, for someone who does not have Flow Tower (#574). The **PDF** button in Analysis downloads white A4 pages with the charts and figures on screen, for the same range, hidden roles and search; the first page says when they cover only part of the job. No prompts, answers, tool results or check logs are in it. A job opened from a `.tower` file goes to the browser's print dialog and never reaches the server.

### Changed

- The judge of the unattended squad runner costs less (#559). It gets the change and the files the findings name in one request, instead of reading them one by one, and asks at most once for what it was not shown. Five recorded rounds, replayed once with an empty cache, cost $1.58 instead of $2.51; 36 of 41 decisions were the same, and four of the other five kept a finding that was dropped before.
- In the unattended squad runner, a finding on a sensitive area or on the files that run the checks no longer stops the whole issue (#559). The other findings are fixed, and that one is left for a person: it is posted on the issue and comes first in the draft pull request, and the merge gate says NOT READY until a person has ticked it.
- The texts of a call in Trace are readable (#580). A JSON input is shown as YAML, with a document inside it line by line, and an answer keeps its line breaks and indentation. Long texts wrap and scroll inside their own block, and "Show the exact text" can be undone.

### Fixed

- In Trace, opening a second call of the same run shows its own texts, not those of the call before, and the details scroll to it (#580).

## [0.24.0] - 2026-12-29

### Added

- A tower opens by its name from any folder (#562): `flow-tower dev-squad`, and the same for `serve`, `validate`, `audit` and `export --pdf`. Your library is searched first, then the examples; a path that exists always wins.
- Help for every command and a manual (#563): `flow-tower <command> --help` shows that command's examples, parameters and docs page, and `flow-tower help` opens the manual. A mistyped command is answered with the close one (`Did you mean: flow-tower validate?`), and `emit` typed by hand with nothing to send prints its usage instead of ending without a word.
- `flow-tower ps` lists the servers running on this computer and `flow-tower stop` ends the only one, the one on a port, or `--all` (#565). A server is stopped only after it confirms who it is; another program, or a server started by an older version, is named and left alone. The line printed at start says how to stop that server.

### Changed

- `npm link` is a step of the install, so `flow-tower` works from every folder on Linux, macOS and Windows. CI checks it on the three systems (#562).
- The unattended squad runner recovers instead of stopping at the first problem (#559). A red step runs once more with its failure in the task; still red, the architect plans the remaining work once. A verifier HOLD becomes one fix step, then review, security and verifier run again. The limits on cost and time are the same.
- A stopped issue goes on from its green commits when it is labelled `squad:go` again, with the same plan, dropped findings and fix rounds; before, it started over (#559). A changed issue text still starts over.
- A squad review reads up to 800 KB of diff and files instead of 200, so a big change is no longer judged without its own files (#559).
- A squad role can answer with up to 64000 tokens, reasoning included, instead of 16000: every cut review in the recorded runs had stopped at that limit of ours (#559).
- The unattended runner asks a reviewer answer with no verdict once more, as it did for security, and its commits and pull requests have Conventional Commits titles (#559).
- The unattended runner waits and tries again when GitHub refuses a call, and a refused comment no longer stops the issue. It uses the REST API, whose limit is apart from the one `gh issue` and `gh pr` use up (#559).
- A squad model call has 10 minutes instead of 3, and one that is cut while its answer is read is asked once more instead of ending the run (#559).
- The findings a review keeps become fix steps of at most three, the ones on the same file together, instead of one step with all of them (#559).
- A stopped issue that resumes in the middle of a fix round finishes that round first. Before, a new round could reuse the names of committed fix steps, skip them and record their findings as fixed (#559).
- When a commit hook refuses a squad step, the coder gets the hook's message in the second run. Examples and tests must use invented names (#559).
- The squad's verifier gives its evidence for each criterion, and a criterion without evidence is a HOLD (#559).
- The unattended runner's reviewers see the whole change, each changed file in full and the local files it imports; before, they saw only the diff of the `review` folders (#559). `pack.mjs --context` does the same by hand.
- A review finding needs a proof and must come from the change. The runner gives the reviewers and the judge the findings dropped in earlier rounds, so one comes back only with new evidence (#559).
- A review pack over its size limit leaves out only the files that do not fit, and names them, instead of dropping every full file (#559).

### Fixed

- Trace and Analysis open on macOS (#573). In v0.23.0 they gave an empty page there: two files had names that differed only in the first letter, and the disk of a Mac ignores case by default. Windows ignores case too, but was not tried. A test now refuses such names.
- The full check passes on macOS: the squad scripts run when their path goes through a link, as in the macOS temp folder, `flow-tower help` prints no locale warning, and a roadmap is counted once (#573).
- The PDF counts as agents the nodes of type `agent`, like the rest of the app. The summary, the cover and the facts of each layer counted only the nodes linked to the `agents:` section, so a tower without one showed 0 (#567).

## [0.23.0] - 2026-12-28

### Added

- Dev squad run records, off by default (#525): with `"tracing": true` in the user folder's `config.json`, each role run writes its inputs, model calls, tool calls, report and objections, and each step its check and commit, to a private `runs.db` on this machine. Texts expire after 14 days. The tables are neutral (`source`, `job`, `phase`, `agent`, `parent_id`), so other systems can write them.
- **Trace** and **Analysis**, two workspaces beside the classic tower (#525). They appear once a job is recorded. Trace shows a job as a tower of phases over a time bar, down to each prompt, tool call and objection; Analysis shows time, cost, reviews, files, tools and problems for the part of the bar in view. All figures come from code. Shift + 1, 2, 3 switch workspace. See `docs/trace.md`.
- A recorded job can be saved as one compressed `.tower` file, with or without prompts, from the **Share** button of Trace and Analysis, and opened by a teammate from the same button, Settings or a drop on the page (#525, #551). An opened file is checked field by field and stays in that page.
- Voice in Trace and Analysis (#529): fixed phrases move between the workspaces and along the time bar, the decision model picks a phase or a role, and the agent answers about the open job from its records ("which agent cost the most?", "what should I improve?").
- Trace and Analysis show only the jobs of the tower on screen, with the same tower in other projects listed apart (#530). A `.tower` timeline file names its tower and opens there, or alone when the tower is not in the library.
- A replay says what is happening: who works, on which call, the errors so far. A line opens its request and answer, and the replay can stop at each error. Speeds down to ¼× (#532).
- The time bar and the time tower say on hover which phase a block belongs to, who did it and how long it took. The voice assistant explains the selected event in full: its call, times, tokens, objections and texts (#532).
- Replay plays what is selected and stops at its end: an event, a phase, or several events without the time between them. The line that says where it starts can be dragged (#531).
- The time bar of Trace and Analysis scrolls and zooms without losing frames: the lanes slide instead of being redrawn, and the panels follow when the gesture ends (#533).
- `tools/squad/decide.mjs` records what became of a review objection: fixed, dropped or postponed, with the reason (#525).
- The skills say how to set up Trace and Analysis (#525): `flow-tower-squad` turns the recording on and links jobs to their tower, `flow-tower-optimize` uses the figures of Analysis as evidence. Reinstall them with `flow-tower install-skill`.

### Changed

- Analysis is one page of charts, all open (#551). At the top: how the job ended, what to improve first and what it cost, five figures against the usual ones. Then what happened and what held it up, where the money went, why answers were cut short, whether the reviews helped, the dearest runs, the files that kept coming back, the tools, the context and the speed of the models. A click selects the events in the time bar; every event, call and part of the tower is in a table (#534).
- Voice acts and answers sooner (#553). The work starts after 0.3 s of silence: when the pause ends, the text is usually ready, and the choice of the command and the first step of the answer are under way. A phrase that goes on drops all of it, so nothing runs on half a phrase or twice. Transcription asks the fastest provider first, still with zero data retention.
- Analysis follows the browser's zoom and the width of its panel, so its text stays readable on a small screen (#534).
- Header: YAML checks, microphone, LIVE and settings stay at the right edge at every width; on a small window they get shorter instead of scrolling away (#547).
- The Layers panel grows down to the node types below it, and the layer in focus is always in view (#547).
- Links use the lighter blue of the theme, readable on every background (#529).
- Costs read the same everywhere: two decimals from $0.10 up, four below, never three, so one dollar no longer looks like a thousand. Large counts always use a comma between thousands, whatever the language of the computer (#551).

### Fixed

- The voice assistant no longer drops a remark on its last answer as if it were noise (#544).
- The header scrolls sideways when the window is small or the page is zoomed: the path of towers stays readable, and every control can be reached (#535).
- Redaction of a long text without spaces no longer takes seconds (#525).
- The table of the files that kept coming back is ordered by the runs that edited each file, so the most edited one is never left out (#529).
- The Live panel stays readable after Trace or Analysis was open: their styles no longer squeeze its rows (#552). Messages take two lines, machine and user are written once when every event shares them, and on a low window the list takes the height between the two bars.

### Security

- The recorded jobs are readable only from the machine that holds them: `/api/traces` refuses remote viewers, hub viewers and other sites, and opens the file read-only (#525).
- The GitHub Actions example of the hub ran `npm i -g flow-tower`, a name nobody had registered on npm: anyone could have published it and run code in that job. The name is now held by the maintainer with a placeholder package. It now uses a tagged checkout, the optimize skill no longer suggests `npx flow-tower`, and a test refuses both. If you copied `integrations/hub/github-actions.yml`, copy it again.

## [0.22.0] - 2026-12-25

### Added

- Voice commands in your own words (#518). A decision model (`google/gemini-decision-2`) settles what the local parser does not know: a sure action runs in about half a second, speech not meant for the app is ignored, the rest goes to the voice agent. `FLOW_TOWER_DECISION_MODEL` (`off` removes it) and `FLOW_TOWER_DECISION_THRESHOLD`. It sends the words and the open tower's layer and node names to OpenRouter, with zero data retention.
- "Spiegami questo livello nodo per nodo" / "explain this layer" walks one layer aloud, every node (#518).
- Settings > Voice > End-of-speech pause: Quick, Normal or Long (#518).
- The voice journal, still off by default, also records who handled each turn, the models, the decision and its probability (#518).

### Changed

- The voice agent uses `meta/muse-ember-1.1` with minimal reasoning (65 of 66 benchmark answers right, against 52 for the previous default; illustrative) and up to 6 steps. `FLOW_TOWER_AGENT_EFFORT` sets the reasoning (#518).
- Spoken replies use a calm male Google voice (`google/gemini-3.8-flash-lite-tts`, `Charon`), about a third of the previous price and about 1 s slower to start (#518).
- "Spiegami la torre" / "explain the tower" explains the tower in general: an intro, then one sentence per layer. "Nodo per nodo" / "node by node" walks every node, and selects each one while it explains it; an agent explanation of layers does the same (#518).
- Talking over a spoken reply stops it at once (it was off by default, and waited for three transcribed words). "Wait" ends it with no answer, "ok" or a cough lets it go on, and it turns itself off for the session when the speakers reach the microphone (#518).
- A command ends after 0.9 s of silence instead of 0.6 s (#518).

### Fixed

- Voice sees the links of a node, not only its local files: it said "no files" where the Files tab showed some (#518).
- An objection to the last answer is no longer close to being ignored as background speech (#518).
- "Grazie." that the transcription adds around real words is removed (#518).
- Coming back from a nested tower, the camera lands on the node that opened it instead of a point far below it (#518).
- "Nodo" transcribed as "video", "mondo" or "questionare" is read as the node, a sentence can last 20 s instead of 8, and asking for the files of a named node selects it first (#518).
- The voice agent no longer answers "…" when it runs out of steps (#518).
- A word spoken while the microphone changes recorder keeps its first syllable (#518).

### Security

- Vite 8.3.8 and parse5 8.1.1 close GHSA-p4f5-76q4-ffq7 and GHSA-wp8c-jm64-5g84. After updating a checkout, run `npm ci` and restart every server, hubs included (#521).
- The server refuses requests from other sites for its modules and files; opening the app from a link still works (#521).

## [0.21.0] - 2026-12-16

### Added

- The PDF menu downloads the file (#511). The server prints the document in headless Chromium with the same checks as `flow-tower export` (`GET /api/pdf?doc=&level=`), and the menu shows how long the print has run, with a Cancel button. Each level also has a **Print view** button, which opens the page for the browser's print dialog as before. The menu falls back to it when the server has no browser, and in the static demo. A remote hub viewer always gets the print view, because the server's own browser reads files as a local user (airline-support at level 3: 2.7 s, game-studio at level 3: 9 s).
- `examples/devops-studio` lights up live while a review runs (#493). The tower's `match:` rules light the scripts, the linters on the drafts, the run's branch and draft PR from the lead's commands (the run folder is now named `devops-studio-<project>-<run date>` so the rules can tell it apart), each expert, the synthesizer and the fact checker from the `DevOps <expert>` description the lead now launches them with, and the cards, facts, scorecard, skills and MCP servers when an expert uses them. Work on the repository lights nothing, and the dev squad's own `security` and `release` runs no longer light the experts of the same name. A test feeds Claude Code hook payloads through the adapter and checks which nodes each one lights.

- `examples/devops-studio` draws the DevOps workflow (#497). The report opens with two Mermaid diagrams of the whole path a change takes, from a commit to production and back (rollback, restore, incident): as it runs today, with every step marked as run by a tool, by a person or missing, and as it should run in production at the project's tier, each step tied to its launch-plan row or draft. `check-grounded.mjs` checks both diagrams are there, every node has a known kind and the target has no missing step.

- `examples/devops-studio` checks that a cited line says what the finding claims (#499). Every finding quotes the line it cites (`` `repo/path:12` quote `const ok = await db.ping()` ``), and `check-grounded.mjs` compares the quote with the cited lines at the reviewed commit, ignoring whitespace; a quote under 12 characters proves nothing. With `--quotes`, which the lead and the synthesizer now pass, a finding without a verified quote is reported. A guessed line inside the right file no longer passes.
- `examples/devops-studio` reads the whole organization and the team's plan before it advises (#499). `repos.mjs` lists every repo of the owners into `scope.json` and stops the run when one is neither cloned nor excluded with a reason; `plan.mjs` adds the open issues, milestones, open PRs and roadmap files (titles and metadata only) to `facts.json`. A cartographer writes a system model first and the lead answers its questions from issues and files before asking the team; a judge on another model family scores whether the report understood the system, scope, plan, known problems and questions, and factual corrections land in the body. The report opens with a one-page Decision, a Capacity check against the team's time, a Gantt of the plan against the team's milestones and a glossary; the team's recorded decisions, prices and gates bind the plan unless the report says why it revises them.

### Changed

- The tower PDF is vector and prints at full scale (#511). The 3D view of each chapter is an SVG drawn from the scene's own layout (`src/app/doc/towerIso.ts`) instead of a WebGL capture, so an export needs no GPU (airline-support at level 3: 0 raster images instead of 1, 1.8 MB instead of 2.4 MB, 5 s); the capture iframe, the PNG crop, the snapshot page, `snap=0` and the GPU probe of `src/cli/browser.ts` (`FLOW_TOWER_GL`) are gone. Drawings scale to their box (the cover map fills the cover, a layer drawing fills its landscape page with its heading), the document control and the contents share a page, headings stay with what follows, and the files appendix wraps long lines with a hanging indent under its line numbers.
- The dev squad follows the pstack comment rules (#507). Every prompt, task header and `code-standards` rule 7 keep only five kinds of comment: a license header, a doc comment on an exported API, a note on behaviour that code we cannot change forces, an issue or RFC link for a constraint the code cannot express, and a formatter directive. Our own code that needs a why is renamed, extracted or typed instead. The reviewer reports a comment outside those kinds, and any new lint or type suppression, as a finding. The `untyped-mjs` skill is gone: `tsconfig.json` sets `allowJs`, so tests import the `.mjs` modules with their real types.
- `examples/devops-studio` picks its models by quality per price, measured on a real six-repo review on top of the Artificial Analysis Intelligence Index, through OpenRouter: GPT-6.2 Sol for the lead, the cartographer and the experts, GPT-6.2 Astra for security and the situation judge, Claude Opus 5.5 for the synthesizer, Gemini 4 Hydrogen for the fact checker. The judge sends a misread back to the synthesizer up to three times instead of once (#499).
- `examples/devops-studio` answers "do we need Docker, Kubernetes, Kafka, Grafana, Terraform?" for the reviewed service: `tools.md` catalogues 63 tool categories, AI and model operations included, each with the decision card behind it, and the report gives every one a verdict (now, later with the signal, already in place, or not for this service and why), including those the team does not use (#499).
- DevOps Studio's judge checks the tools table row by row, treats an open vulnerability issue as a claim to compare with the installed version (a stale issue is reported as stale), and requires the report to say how many of the team's open issues it read and placed (#499).
- DevOps Studio's `ready.mjs` stops a run before the experts when the team's plan is missing or osv-scanner or gitleaks did not run, naming each gap (#499).
- DevOps Studio checks a report for the people who receive it: `check-drafts.mjs` reads each drafted script against the repo it deploys, `check-reader.mjs` checks the first page, the glossary, the diagrams and the launch plan's "Done when", and three readers (founder, CTO, developer new to operations) must each score 8 of 10. The template adds a founder's page, the week in operations and a tools map (#499).
- `examples/devops-studio` leaves law and compliance out of scope: sensitive data raises technical controls (encryption, logged access, erasure that includes backups, a leak runbook), and tier 3 is selected by availability, enterprise size or a contract, no longer by a regulation.
- Service tests and a changelog example use placeholder account and machine names (#495).

### Fixed

- `flow-tower export --level 4` refused every library. The page check read every project's control table, so the last project's counts replaced the library totals (#511).
- The tower PDF printed every page at about three quarters of its size: the files appendix had no style, so one long source line made the page wider than A4 and Chromium shrank the whole document to fit (#511).
- The document page and `flow-tower report` printed in whatever fonts the machine had (LiberationSans, DejaVuSans on Linux): the page now loads Rajdhani, JetBrains Mono and Orbitron, and the report embeds them as `@font-face` data, so the PDF looks the same everywhere (#511).
- A level-4 library printed the first project's map on every project cover (#511).
- `examples/model-benchmark`: three judge logs no longer print the absolute checkout path of the machine that ran them (#505).

- `examples/devops-studio` runs from a copy (#503). The prompts call the scripts and cards through `<studio>`, the studio's folder (`examples/devops-studio` in a checkout, `./devops-studio` after `flow-tower copy devops-studio`), instead of this repo's path; the lead launches each role on its agent's model through the dev squad's runner when the harness cannot; the gallery row describes the current studio.

- `examples/devops-studio`: the tower, the prompts and the README agree again (#501). `lead.md` runs `check-drafts.mjs` and `check-reader.mjs` by their path from the repo root (the old commands failed and lit nothing), the readable gate returns once as the tower says, the synthesizer is told to return the report between the markers the lead reads, repos are cloned into the run folder where the scripts look, and `plan.mjs` reruns after a context correction. The agents declare the tools their prompts use; the lint node and the README name the linters the lead runs; tier 3 is enterprise; README "Run it" follows the current lead.

## [0.20.0] - 2026-12-05

### Added

- `examples/devops-studio`: a production-readiness review of a service from its repos (#476). Scripts read the repos, run the open-source scanners that are installed (gitleaks with extra rules for UUID-format keys, osv-scanner, semgrep, zizmor, actionlint, hadolint, checkov) and score a 42-item checklist (CI/CD, tests, supply chain, environments and release, runtime, MongoDB, API security, observability). Each check applies to the repo roles it fits and is read against the project's stage, deploy model and code host plan; besides pass, fail and open a check can be n/a, unavailable on the plan or not run, and a failed or missing scanner is never a clean result. A panel of DevOps experts, run as subagents of the user's own session, gets only what code cannot decide; a script verifies every citation in the report at the reviewed commit. Tuned on a real five-repo project. A nested tower draws the reference pipeline.
- `examples/devops-studio` advises like a DevOps engineer fitted to the team (#480). The context form carries a project profile (organisation, team, budget, load, promised uptime, regulation, data, deadline, skills, cloud) that places the project on a maturity tier from 0 to 3; each check applies from its own tier, and a one-person team gets a compensating control instead of a permanent review blocker. Forty decision cards, researched from primary sources read on 2026-12-04, answer the questions of putting a web app or an API online and running it (where to run it, how many servers, the edge, environments, IaC and GitOps, pipeline, releases, artifacts, migrations, logs, metrics, tracing, alerts and SLOs, incidents, runbooks, recovery, databases, backups, files, email, secrets, access, network, patching, API protection, security frames, cost, team, the order of the work): each a ladder from the smallest setup to the heaviest with a default per tier, signals to move up and when not to adopt. The inventory reports which step of each card a repo is on, reference architectures put the defaults together per tier, and the report opens with a target platform. DOP03 accepts GitHub's workflow dependency lockfile. A test keeps the cards in their format.
- `examples/devops-studio` was tested on seven requests over six repos (four public templates and apps, two larger services) and scored by a blind judge in three rounds (#480). From what the runs found: a launch plan led by a short gate of the five risks (data lost or leaked, takeover, an unnoticed or unrecoverable outage, a bill with no ceiling), then the tier's before-launch steps, the first 30 days and the first quarter; downtime in minutes per month; a fact checker that settles each product, price, legal and guarantee claim against the cards and the vendors' own pages before the team reads the report; product facts only from a card's source, a page read in the run or "to verify"; the code overrides the form's tier, stack and deploy model when they disagree; a lead never prints a secret line unmasked. The scripts learned many more stacks and CI systems (Travis, CircleCI, Jenkins, Bitbucket, Azure; Hono, React Router, Next.js; Go, .NET and Gradle dependencies; pydantic, Joi and zod settings; Kubernetes grace periods; pm2), and `check-grounded` also checks the experts' findings files, `(new)` and `(changed)` drafts and paths written without their repo.
- `examples/devops-studio` never advises from stale knowledge (#484). The lead takes the run date from the system and gives it to every agent; a version, edition, practice or tool status comes from a card, a page read in the run, or is marked "to verify". `scripts/stale-cards.mjs` lists the cards whose sources were read more than 90 days before the run, and the lead re-reads them before use. The fact checker also flags an edition that is no longer current and a recommended tool, action or service that is deprecated or sunset. The cited editions were re-checked on 2026-12-05 (OWASP API Top 10 2023 is still current; OWASP Top 10:2025, the SSDF v1.2 draft of December 2025 and PCI SSC's 2026 request for comments on PCI DSS are added).
- A verification skill for agents that change this repository, `.claude/skills/verify-flow-tower`: one helper launches an isolated instance (its own port and user folder), checks it, drives the viewer, the events API and `validate` as a user would, keeps screenshots, app state, HTTP answers and CLI output as evidence, and stops the instance by its recorded PID. A feature map covers the library, layers and views, live events and `validate` (#448).

### Fixed

- The squad's review pack and the loop's `diff` tool print the same diff on every machine (#478): `a/` and `b/` prefixes, no color, no external diff or textconv, paths from the repo root, whatever the user's git config says. With `diff.mnemonicprefix=true` reviewers got `c/` and `w/` headers, and `tests/squad-prs-hostile.test.ts` failed.

- `flow-tower check-example` no longer reports the machine's username and hostname when `CI` is set (#482). On a GitHub-hosted runner the user is `runner`, so an example that talks about CI runners failed the CI step that checks new example folders.
- The autopilot's time limit (`runner.minutes`) now cuts a running stage (#464, #471). Role runs, `steps.sh` and review passes run as async children in their own process group; at the deadline the whole group is killed and the issue stops with `timeout after N min`. Before, every stage ran through `spawnSync`, so a stalled coder held a run for 50 minutes and the limit was checked only between stages.
- Ctrl-C or SIGTERM on the autopilot stops the running stage at once, reports the issue as failed (`runner stopped (signal)`) and exits 130 or 143 (#464). Before, the handler ran only after the stage returned, when no issue was current, and a one-shot run exited 0.
- A `run` command in the squad's tool loop is killed with SIGKILL at its 10 minute limit (#471): a check that ignores SIGTERM held `execFileSync` past its timeout.
- Every autopilot role run takes its model from the main checkout's `squad.json`, and `steps.sh` its coder model, not from the worktree copy the coder can edit (#464).
- `squad doctor` looks for the OpenRouter key in the same places as `run.mjs` (the checkout's and the main checkout's git-ignored key file too), so it no longer reports FAIL on a key the run finds (#464).
- The PR steward shows a gate that crashed as `GATE ERROR` with its reason, not as an empty NOT READY row (#464). `run.mjs --help` lists every role, lead-judge included, and the pack states the gate's real rule for a misquoted finding (#464).
- On Windows the squad refused every coder write (`read-only for coder: scripts\x\y.py`) and its secret patterns missed a nested secret path: the runner now compares repo paths with `/` on every OS, through one `relPosix` helper in `guard.mjs` used by `run.mjs`, `pack.mjs` and `gate.mjs` (#446).
- `squad init` run inside a git worktree named the squad and its tower after the worktree folder; it now takes the main checkout's name, and a submodule keeps its own (#470). The squad skill's set-up step covers projects that take every change through a pull request: commit the squad files on a branch and start worktrees after it is merged.

### Security

- `cross-spawn` 7.1.2 (lockfile only, through `@react-three/drei` and `cross-env`): 7.0.6 had a critical and two high advisories, command and argument injection on Windows (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f) (#489). `.gitleaksignore` lists the fake credentials of the DevOps Studio CI tests, checked by hand, so the full-history secret scan is clean again.
- Autopilot failure comments, which are public, no longer carry local paths: the home and temp folders print as `~` and `<tmp>` (#464). A red step's output named the role log and the check folder, so it posted the machine's user name.
- `pack.mjs` reads a `--files` entry at the real path its guard checked, so a symlink swapped in after the check cannot redirect the read, and the merge gate verifies a finding's quote only against a file git tracks: a quote from an untracked file was never reviewed and stays unverified (#303).

## [0.19.0] - 2026-11-23

### Changed

- Dev squad model defaults, measured on four real pull requests of this repository (#447, [results](examples/model-benchmark/results/2026-11-22-squad-roles.md)): reviewer and security move to `minimax/minimax-m3.1-flash` (it saw 7 of 12 kept defects, against 4 for `z-ai/glm-5.3-flash`, and had no failed run, against 3 empty answers in 16 for `deepseek/deepseek-v4.1-flash`), the lead-judge to `google/gemini-4-carbon` (18 of 18 keep/drop sets, against 15 for `anthropic/claude-sonnet-5.5`). Researcher and verifier keep `z-ai/glm-5.3-flash` as their own default: a project that sets only `models.reviewer` no longer moves them with it.
- `pack.mjs` tells the reviewer and the security pass to answer `changes` only when a finding is critical or high (#449). On clean heads, 62 of 97 failed reviews had been a `changes` verdict with medium or low findings only, which the merge gate blocks on.
- The merge gate decides on the findings (#449): it blocks on critical, high and unknown-severity findings, and refuses a `changes` verdict without one as a malformed answer, with its own reason. After the pack rule above, 31 of 31 verdicts matched the severities, so the refusal fires only on an answer that breaks the rule.
- Squad role logs are written to `squad-logs/` beside the cost ledger (`SQUAD_LOGS` overrides), no longer into `tools/squad/` (#453). 2154 logs (116 MB) there made the tests that copy the runner time out. Logs left in `tools/squad/` by older runs can be deleted.
- The autopilot's worktree is `<repo>-squad/<n>` beside the repo, no longer in the user folder (#462). Flow Tower refuses to read files in the user folder, so its own check failed 149 tests in a worktree there. The four `squad:*` labels must exist; the README gives the one-time command.
- The Dev Squad tower draws every exit, refusal, retry and cap of the squad code as it behaves today: 54 nodes and 37 links, and 12 nodes in the runner-loop tower, checked against the code by fresh reviewers (#462). Code gaps found on the way are in #464.

### Fixed

- `pack.mjs` and the loop's `diff` tool diff from the merge base of the base and the head, and the pack prints `Merge base: <sha>` (#452). A base that moved on after the branch started was shown as reverted by the pull request: 8 of 17 critical or high findings on one such pack of #447 said so.
- The autopilot's fix step carries lead-judge's reason for each kept finding (#462). On the #460 run the reviewer's fix was conditional, the coder read the condition as met and changed nothing, and the issue failed, although the judge had kept the finding for another reason.
- An autopilot plan step can name files it only reads (`reads`), and the architect is told that criteria describe the change, not the runner's own work (#462). A step that created every file was told to read nothing, although its text had to come from the README.
- Test runs no longer send live events to a running viewer on port 5317 (#462): the test setup points `FLOW_TOWER_URL` at a closed port. Three squad test files alone sent it 108 events.
- The autopilot runs `commands.setup` (`npm ci` here) in each fresh worktree, read from the main checkout's `squad.json` (#462). A new worktree had no dependencies, so the first check of every step failed on a project that has them.
- The PR steward's passes light `quality.reviewer` and `quality.security`, the tower's nodes, not `specialists.*` (#458).
- The squad skill's manual review sends stderr to its own file, so a warning cannot move the reviewed commit the gate reads (#458).
- The PR steward's security pass falls back to the reviewer's model only when it is another model, and a failed attempt's stderr is printed (#456). Since #447 both default to the same model, so the fallback was a third identical try.

### Added

- Squad coding standards (#457): `tools/squad/skills/code-standards.md`, given to the coder and the reviewer on every run, so code is written and judged by the same rules and a finding cites the rule; `tests.md`, added by the `Skills:` line of a step that writes a test, and by the autopilot planner itself when a step's `Files:` names one; `design.md` for the architect (data shape first, two shapes compared, vertical steps). Measured on the reviewer: no harm to defect finding, within noise ([results](examples/model-benchmark/results/2026-11-22-squad-roles.md#the-coding-standards-on-the-reviewer-457)). The squad skill's tower check after the code is now a line-by-line comparison. Each says how the lead keeps it: a rule from the maintainer's principles or a real failure, removed once a check enforces it.
- `examples/model-benchmark`: the squad review cases from four real pull requests, and `scripts/squad-roles.mjs` and `scripts/squad-loop.mjs`, which run benchmark tasks through `tools/squad/run.mjs` as the squad sends them and score them with the merge gate's own checks (#447).
- Embed mode for the static build: `index.html?embed=1` turns the simulator off and exposes `window.flowTowerEmbed` (`apply(events)`, `open(towerId)`) so a host app can push real hub events; targets are recomputed against the embedded workspace; `&chrome=0` hides the top bar and library. Glyphs outside the latin subset still need the CDN (#208) (#444).

## [0.18.0] - 2026-11-03

### Security

- Squad runner: a literal plan entry whose folder holds a control path needs the plan sign-off, since the coder may write that whole folder (`tools/helper.mjs` granted `tools/`, so `tools/squad/`) (#435).

### Added

- Squad: project skills. `tools/squad/skills/<name>.md` holds know-how only some jobs need; `squad.json` `skills` gives a role its skills, a task's `Skills:` line adds them for one run; names only, size-capped, checked by `squad doctor`; with none set, prompts are unchanged. This repo ships `bash-3-2`, `untyped-mjs` and `file-size` (#432).
- Phone layout: at phone width the tower view shows one panel at a time (Layers, Info, Legend tabs) as a bottom sheet, the bottom bar scrolls sideways, and the mouse and keyboard hint is hidden; the library's hub badge no longer wraps word by word (#436).

### Fixed

- e2e: the tower-card test on a phone opens the Info tab, as the phone layout does (#441).
- Squad: the step-scope tests no longer inherit `SQUAD_ADOPT`, so a continued step's check is not RED for that alone (#438).

### Changed

- Squad: `run.mjs --base <rev>` sets the `diff` base for one run, and the `diff` tool starts with the commit list, so a read-only role on a stacked branch judges only its own commits and can confirm them (#425).
- Squad: reviewer findings carry the same severity scale as security (critical, high, medium, low; `low` is a note that should not block), so a verified critical or high reviewer finding now stops the gate even with an `approve` verdict, a finding with no known severity stops it too (fails closed), and a gate of your own can key on severities instead of an empty findings list (#427).

## [0.17.0] - 2026-11-02

### Security

- Squad runner: a glob plan entry needs the plan sign-off when a control path (`.github/`, `tools/squad/`, `package.json`) starts with its text before the first `*`, so `tools/*/runner-core.mjs`, `**/x` or `*.json` no longer reach a control file without a person (#391).

### Fixed

- Squad: `SQUAD_ADOPT=<paths>` hands a red step's leftover edits to the step that continues it (they were kept out as local edits, so a continuation committed only its own change and still read green); a step that names a kept-out path exactly in `Files:` is RED before the coder runs. The README says how to continue a red step and that edge cases get explicit settings, not guesses (#416).
- Squad: a `finish` sent in the same reply as other tool calls is refused: those calls run and return their results, and `finish` must come alone in a later reply, so a report is never written before the results it describes (#426).
- Squad: the `grep` tool passes the pattern with `-e`, so a pattern that starts with a dash is searched instead of read as a git option; only git grep's no-match exit reads as `no match`, any other failure says `grep failed: …` (#424).
- Squad: `steps.sh` makes `REPO` and the task folder absolute before it starts, so a relative path no longer turns a green step RED at commit (#394).
- Squad: `run.mjs` counts a `[… cut N KB]` marker only when it is a whole line, as `pack.mjs` writes it, so a pack that embeds `pack.mjs` itself no longer reads as `trimmed: 999999 KB` (#422).
- Squad: `steps.sh`'s sweep of coder probe files skips the task folder, so a task named like a probe (`01-check-probe.md`) is no longer deleted before staging (#420).
- Sharing: systemd units (`.service`, `.timer`, `.socket`, `.path`, `.target`), `.conf`, `.ini`, `.cfg` and `Dockerfile`, `Containerfile`, `Makefile`, `Procfile` are shared as text; secret names are still refused first, and the extension is read from the file name, not its folder (#407).
- Sharing: an agent's required files (in `agents:` without `optional`) enter the loader's referenced files, so `share --files` sends them and the hub opens them instead of answering 403; validation output is unchanged (#406).
- Squad: `squad doctor` checks that the check command can start (`python3 -m pytest`: the module is found with `find_spec`, never run; any other program is on PATH or, as a relative path, in the repo root) and fails naming it, before a paid step goes red on it (#405).
- Squad: `squad.json` takes `style: { language, maxFileLines }` (default `English`, `400`); every prompt, task Rules line and review focus uses them, so a project's rules (say, Italian comments and 800 lines) no longer sit next to "English only" and "~400 lines" (#404).
- Squad: an empty oneshot answer prints its `finish_reason`, tokens (prompt, completion, reasoning) and generation id, and the ledger records its real cost (null when unknown, never 0); an empty answer cut at the output budget is retried once with twice the budget (#412).
- Squad: `steps.sh` passes each path as `:(literal)` instead of exporting `GIT_LITERAL_PATHSPECS`, so a project's pre-commit hook that globs (`git ls-files -- 'dir/*'`) sees its files again (#403); it runs on macOS bash 3.2 (no `mapfile`) and its private copy gets a random name there (#396).
- Scene: a live chip that would cover another one moves above it, so nearby working nodes keep readable chips (#398).
- Live feed: the header counts the scope on screen, so Tower agrees with the `LIVE ERR` chip; the Tower scope says how many events matched no node, with a link to them; repeated errors on one node fold into one row (`×5`); a failed layer stays red in the layer list, with its count, until the feed's Clear (#397).
- CLI: a mistyped option prints one line (`flow-tower: Unknown option '--x' … (flow-tower --help lists the options)`) and exits 1 instead of Node's stack trace; `emit` takes `--call` to pair a start with its end (#400).
- Server: inside a library folder only folders, `*.tower.yaml` files and the files towers reference are watched (never `node_modules` or hidden folders), and Vite no longer watches the squad's role logs or `.stress`. A library holding a Python venv used up the system's file watchers, so other servers logged `ENOSPC` for every file (#401).

## [0.16.1] - 2026-11-02

### Changed

- Squad: the coder changes only the lines the task needs; a file that would pass ~400 lines is reported in `Known gaps` instead of trimming other code. The README says each role keeps its tasks in its own folder, since `steps.sh` runs every file as a coder step (#386).

### Fixed

- Squad runner: an answer is the first json object block that validates, so an echoed template or a quoted draft no longer wins; a role answer is read without `run.mjs` header lines, so a verifier PASS is read (it was always held); an unreadable triage answer is asked for once more; `file:~200` citations resolve; a person can release one issue's plan sign-off with `SQUAD_APPROVE=<issue number>`, posted on the issue (#369).
- CLI: `report` and `export` run from a checkout path with spaces (the entry guard compared a percent-encoded URL with a raw path), the update command quotes the folder, and the tests pass there (#307).
- dev-squad example: the README counts nine layers (the unattended runner is the ninth) and the GLM node no longer claims the architect, which defaults to GPT 6.1 Terra (#371).
- Squad: when `pack.mjs` trimmed a review or security task to fit, `run.mjs` prints a `trimmed: N KB` header and `gate.mjs` adds a note that the pass did not see the whole change, so READY no longer reads as full coverage (#383).
- Squad: `squad.json` refuses a command with shell syntax (`&&`, pipes, redirects, `$(…)`, quotes) when it is loaded, and `squad doctor` reports it: the runner runs commands without a shell, so such a command could only fail at every step (#382).

### Security

- Squad runner: a plan file entry with a comma or a line break is refused, so `src/a.js, .github/x` can no longer pass the control-file sign-off as one path and then reach the coder as two (#391).

## [0.16.0] - 2026-11-01

### Added
- Unattended Dev Squad runner (#320): `node tools/squad/runner.mjs` works issues labelled `squad:go` on one OpenRouter key, with no session and no SDK, one at a time. The procedure is in code (triage, worktree, plan, steps, review and security, lead-judge, fix rounds, verifier, draft PR, gate); the models only judge. It stops at a draft PR or with `squad:failed` and the reason. Limits (`usdPerIssue`, `minutes`, `fixRounds`, `pollMinutes`) are in `squad.json`, and a lock allows one runner. New role `lead-judge` (default Claude Sonnet 5.5) and architect default GPT-6.1 Terra, both from the #362 benchmark. New runner files: `runner.mjs`, `runner-core.mjs`, `runner-deps.mjs`, `runner-gh.mjs`, `runner-plan.mjs`, `runner-judge.mjs`.
- Dev Squad tower, unattended runner (#320): a ninth layer shows how `runner.mjs` works labelled issues with no session: poll `squad:go`, claim, a code-driven lead, the new `lead-judge` role, limits, a draft-PR stop point and `squad:failed`. Model choices come from the #362 benchmark: lead-judge Claude Sonnet 5.5, unattended architect GPT-6.1 Terra. Role card `roles/lead-judge.md`.

### Known limits
- Unattended runner (#320): five external acceptance replays each stopped safely, with the work committed and the reason on the issue; none has yet reached the draft PR on its own. The last stop: a fix that needed a test file outside the fix scope. Project checks run in the runner's process, next to its OpenRouter key and GitHub token (#375): run it only on trusted repositories.

### Removed
- Dev Squad Claude Agent SDK backend (#355): `examples/dev-squad/src` (the webhook pipeline on `@anthropic-ai/claude-agent-sdk`), its deploy files, Claude Code settings, prompts, memory and sample logs, and their tests. The squad depends on no SDK: one OpenRouter key, the user's own session as lead in any harness.

### Fixed
- Unattended Squad role prompts explicitly require the machine-readable result in the finish report; the judge and verifier receive the original issue alongside the plan, preserving requirements omitted by a summary. A kept finding can name up to 5 supporting files its fix must edit; every path on a fix step's `Files:` line must be a concrete regular file outside secret paths, and plans or fixes whose files reach `.github/`, `tools/squad/` or `package.json` (also through a directory, glob or `+` entry) need a person; mentioning those files in the issue text does not stop it (#320). The architect's plan steps hold only code changes and list only the files each must edit; checks, review, verifier and the draft PR stay with the runner (#320). A fix round's `Files:` entries are optional: they bound where the coder may write, so a finding fixed in another file than the one it quotes no longer stops the issue; `(optional)` entries now count for a step's write scope and commit, as their meaning implies. Findings still kept after the last fix round are listed in the draft PR instead of stopping the issue; a security finding stops it unless its severity is clearly `medium` or `low` (#320).
- Temp files no longer fill the disk (#357). Each test run uses its own `TMPDIR`, removed at the end; folders left by crashed runs are swept after 24 h. On 2026-10-31, 2205 leftover folders had filled a `/tmp` quota. `steps.sh` deletes its output folder when every step is green, and its own folders older than 7 days. `run.mjs` prunes role logs beyond the newest 200 that are older than 14 days (new runner file `log-prune.mjs`).

### Changed
- Dev Squad favours the simplest change (#367): every role prompt asks for the minimum that meets the task, with no abstraction, option or check it does not ask for; the reviewer also flags unneeded complexity and duplicated mechanisms; security names the existing guard before proposing a new check.
- Focus mode draws no cross-layer link (#360): with a layer focused in the tower view, the selected node's links to other layers are hidden too, since they ran up to layers the camera hides. The node panel lists them under "Across layers".
- Dev Squad tower (#355): `examples/dev-squad` now models the OpenRouter runner in `tools/squad`: lead in your harness, triage, plan and task files, coder steps, packed review and security, merge gate, setup, cost ledger and models. The role node ids are unchanged. New role cards (`roles/*.md`), a sample `squad.example.json`, the task template and a nested `runner-loop` tower replace the coder and researcher towers. `squad init` installs this smaller bundle.
- Squad `steps.sh` (#353): each step commits only its own files: the write dirs, the folders of its `Files:` entries and the paths those entries match. It no longer stages every tracked change, and local edits from before the run are never staged; a step that modifies one of them is RED. Steps already committed are skipped on a rerun. The coder may write the folders its `Files:` line names. The script runs from a temporary copy, so a step can edit `steps.sh`. New runner file `step-scope.mjs`.
- Focus mode hides cross-layer links (#348): with a layer focused in the tower view, links that do not touch it are no longer drawn, and links that leave it show only for the selected or hovered node and its related nodes, at full strength. They used to stay at 10% and cross the camera's view of the focused layer. Overview and map view are unchanged.
- Dev Squad SDK reference (#347): the deprecated quick-fix route is gone. Triage routes to `full`, `needs_info` or `reject`; a trivial issue gets a one-step plan from the lead and the same review, verification and approval gates. The tower no longer shows the `quickfix` node. The sensitive-area rule that forces a human plan sign-off now also reads the issue body, not only the title and the model-chosen areas.

## [0.15.0] - 2026-10-30

### Security
- Dev Squad approval events (#333, PR #344): a plan approval label needs a current label state, a fresh application event and an actor with current repository push permission. The newer authorized label or comment decision wins; unavailable label evidence and permission errors fail closed.
- Dev Squad SDK reference (#342): test commands use credential-filtered environments and fresh reports; plan approval comments require repository push permission; webhook request bodies are bounded by raw bytes during streaming, before signature verification.

### Added
- Dev Squad acceptance tests (#333, PR #344): eight boundary test files with fixture, loopback and mocked evidence. A fresh isolated install runs the nine roles through the installed runner and a trusted CLI; a wrong implementation yields a real nonzero exit; the tower validates with 0 errors and 0 warnings. Scope and limits are in [docs/dev-squad-harness-trial.md](docs/dev-squad-harness-trial.md); no real provider or GitHub call is claimed.
- Dev Squad acceptance evidence (#333): recorded the Codex-led local nine-role baseline with independent tests and final-head review/security; preserved Pi/Claude Code results and incomplete-role evidence. Closure targets the maintainer-confirmed portable workflow; automatic harness launch remains in #320.
- Portable Dev Squad onboarding (#332, #334): `squad doctor` checks local Node/git, runner/config and OpenRouter readiness without paid calls or mandatory Claude credentials. The user's current harness stays the lead. Shared specialist roles now include triage, architect, researcher, tester, verifier and doc-writer, with canonical tower nodes and per-role model selection. Doc-writer requires explicit writable folders. The skill documents the complete lead-driven workflow and its current safety/budget limitations; cross-harness end-to-end evidence remains tracked in #333.

### Fixed
- Dev Squad SDK pipeline and quality gates (#333, PR #344): unsuccessful quickfix and quality roles stop delivery; empty or unmet verification criteria, a red or unknown suite and explicit gaps hold. Delivery returns explicit outcomes and SDK CLI exits nonzero unless it reaches `pr_open`. The portable runner attempts exactly one terminal live event after each start, including provider/protocol failures and interruption; argument failures before start emit no lifecycle, and an offline viewer remains best effort.
- Squad step limits (#336): exhausted tool loops now exit nonzero instead of falling through as success. The last assistant text is surfaced as bounded, control-stripped **INCOMPLETE** diagnostics, not a verdict. Limits are validated before paid calls and the last two calls include an honest finish reminder. Deterministic tests cover cap outcomes, final-call completion and tool-message pairing; live researcher/verifier repeats at 3/5 steps completed, without claiming guaranteed model compliance.
- Dev Squad installation (#330): `squad init` now distributes the complete canonical eight-layer tower from `examples/dev-squad`, with nested towers, agents, prompts and source. Removed the obsolete reduced tower template and placeholder substitution. Updates preserve existing towers and bundle edits; bundled example logs remain trackable. The task runner does not launch the full SDK pipeline automatically.

## [0.14.0] - 2026-10-28

### Added
- Squad: a local PR steward (#319). `node tools/squad/prs.mjs [--pr n,m] [--force] [--keep] [--dry-run]` reviews and gates the open pull requests: a detached worktree at each head, review and security packed against the PR's own base with the PR text and its linked issue as brief, both passes at once with the fallback rule (an empty or cut answer runs once more, then the security brief goes to the reviewer model), the merge gate, and one summary row per PR with verdicts, findings by severity, gate and cost. A head already reviewed is skipped unless `--force`; worktrees are removed, on failure too. It never merges, approves, comments or pushes. The squad tower has a PR steward layer.
- Dev squad example (#315): simplicity rules and a dependency check that work in every harness (SDK pipeline, OpenRouter loop, interactive Claude Code). The learned patterns now reach the OpenRouter roles (coder, reviewer, security auditor) at the end of their system prompt; the coder gets the project's Prettier + ESLint after every write in the OpenRouter loop, as the PostToolUse hook does in Claude sessions; the reviewer scores `simplicity` (Cognitive Complexity ≤ 15, comments consistent with the code, no helper without a caller); the security auditor's `osv_scan` asks OSV.dev for the advisories of each new or bumped dependency, with the severity and the fix of the range that holds the installed version; child processes of the OpenRouter loop and of format + lint run without the API keys and tokens.
- Example `tutorial-studio` (#308): how to turn a web app into a narrated video tutorial, as a tower and as runnable scripts. Brief, outline and writer prompt; narration and browser actions per scene; one voice clip per scene through OpenRouter's speech endpoint (MP3, or PCM for Gemini TTS), a pilot rendered with three voices; a recording of a scratch instance (own port, empty user folder) in headless Chrome on the GPU at 1920x1080; captions, chapters and EBU R128 loudness through [Argo](https://github.com/shreyaskarnik/argo); a contact sheet with one frame per scene and a review checklist. `npm run dry` runs every action with a silent voice, no key needed. The sample is Flow Tower's own tutorial.
- Tower card in the tower view (#295). At Tower overview (no layer focused, no node selected) the right panel shows the tower's card, which until now only the library showed: description, tags, layers, nodes, agents, sub-towers, models, runtimes, errors and warnings, live usage. It uses the same facts as the library card. Inside a sub-tower it shows that sub-tower. `–` reduces it to its title bar and `+` brings it back; the choice is remembered. The scene is framed beside the open card, and the live feed sits next to it.
- Example tower `agent-council`: a multi-expert deliberation council with a coordinator that selects experts and runs three structured rounds of independent evaluation, critique, and final positions. Synthesiser drafts an operational plan; verifier audits it; consensus supports unanimous, majority, or dissent outcomes. Per-role models on OpenRouter with adversarial coverage from a different-provider red team.

### Changed
- Dev squad kit (#322): the reviewer and the security pass answer in one request with the code packed by default (`now` and `relaxed`; `overnight` stays a batch; `--loop` keeps the tool loop), and only with the JSON verdict the merge gate reads. An answer without one fails the run (`no-verdict` in the ledger); in the loop it is asked again once. Measured on the squad's own runner (540 runs, [results](examples/model-benchmark/results/2026-10-27-squad-roles.md)): in the tool loop the cheap reviewers answered prose instead of the verdict on clean diffs, so the gate could never say READY. The reviewer default is now `z-ai/glm-5.3-flash` (12/12 at a quarter of FlashX's price). The kit's tower records the measured numbers, and the results page walks a fresh project from `squad init` to a fixed security finding for $0.0121.
- Contributing: the working rules live in the repo, so every agent and harness reads them: review before merge and who merges, the issue as the live record, check before proposing, nothing private on GitHub (CLAUDE.md, AGENTS.md); machine-independent gotchas for scratch servers, e2e from a worktree and low memory; the cost skill's tie-break (cheapest per correct answer, then fastest, any provider).
- Contributing and the dev squad: worktrees, scratch servers and their folders are removed after the merge (CLAUDE.md, AGENTS.md, the `flow-tower-squad` skill's new step 12, `tools/squad/README.md`).
- Dev squad (#299): every squad prompt (tool loop and one-request) shares one style line (`STYLE_RULES` in `tools/squad/config.mjs`), which now asks for the efficient approach when it adds no complexity (batches, no repeated work, independent I/O run concurrently, no premature optimization). The `flow-tower-squad` lead starts the review and the security pass together and waits for both. This repo's `squad.json` gives every model the batched-rendering rule. The kit's squad tower shows both.
- Dev squad merge gate (#299): `tools/squad/gate.mjs` is a script, with no model, that says READY or NOT READY for a pull request. It checks CI, mergeable state, draft, a clean worktree at the pull request head, both review verdicts, critical or high findings, and that both passes reviewed the head commit. `pack.mjs` writes that commit only for a clean tree, and the gate reads it only from the run's header. It never merges or approves. Review and security findings now quote their line (`pack.mjs`). The gate checks each quote against the real file and lists the ones it cannot find, or whose quote is too short to prove anything, as unverified: possible hallucinations. An unverified critical or high finding still blocks. The kit's squad tower adds the pull request, CI and the gate before your merge.
- Command-center kit: README § 7 Update covers pulling, `npm ci` only when the lock changed, then recreating Vite's cache folders. Without them the unit fails before it starts (`status=226/NAMESPACE`). It also covers restarting only for server changes and checking `/api/version`. A note covers Tailscale Serve when a web server already holds port 443. The tower's service node says the same.

### Fixed
- Squad: a `--oneshot` or `--batch` answer cut short (`finish_reason` not `stop`) passed as a normal run and was recorded as `finish`; it now fails with `truncated answer` and the ledger outcome `truncated-answer` (#316).
- Dev squad example: the PostToolUse format-lint hook asked ESLint for the `unix` formatter, which ESLint 9 removed, so it never reported a lint problem (#315).
- Tower card: a long tower name is shown whole, wrapped on more lines, instead of cut with an ellipsis; the reduce toggle stays on its first line (#301).

### Security
- Squad (#324): `run.mjs` no longer runs a CLI named by a `--repo` it does not live in. The live events and the `validate` extra took `cli` from the `--repo`'s squad.json, so pointing the runner at someone else's worktree by hand ran code that worktree chose; the PR steward already avoided it. The `cli` of any other checkout is now ignored, with a line on stderr, and the runner's own `.cli`, `FLOW_TOWER_CLI` or PATH is used.
- Dev squad example (#317): the SDK harness's worktree fence was a string prefix test, so a write to `<worktree>/../../x` passed it. It now checks the real path, with symlinks followed (`src/hooks/fence.ts`), refuses `..` segments and dangling links, checks every path field and denies a write call with no path (`NotebookEdit`'s `notebook_path` was never fenced); the OpenRouter loop's write tools use the same test. The children that run the coder's code (tests, checks, the formatter) get an allowlisted environment instead of the parent's minus five keys, so no other exported credential reaches them, and a scratch HOME per worktree, so tools that read `~` find no credentials; tsc, vitest, git, prettier, eslint and npm were checked to work that way. The real home stays readable by an absolute path: the container is the isolation.

## [0.13.0] - 2026-10-23

### Added
- Voice: a guided tour of the tower on screen (#275). "panoramica guidata" / "guided tour" (also "spiegami la torre", "walk me through the tower") explains the tower layer by layer: each layer is focused, an intro says what it does, then one sentence per node while that node lights up. "avanti" / "next", "indietro" / "previous", "dettagli" / "details" (every node of the layer) and "stop" steer it, in the pause between layers or mid-sentence with Interrupt by voice; Esc, another command or leaving the tower end it. The voice agent's model writes the sentences from the tower's own descriptions, in the language of the start phrase, checked against the layer's nodes, asked again once and otherwise replaced by the tower's own text; the next layer is prepared while one plays, and each layer is asked once per tour. About $0.001 per layer (measured once, illustrative). With spoken replies off it runs in the caption. "panoramica" alone still shows the whole tower.

### Changed
- Role catalogue: the models new on OpenRouter since 2026-10-16 re-checked on the same task sets (#281, 84 runs, $0.03). The research pick is now `deepseek/deepseek-v4.1-flash-1017` (6/6, cheaper and faster than the id it replaces); `minimax/minimax-m3.1-flash:free` passes coding, data and orchestrator but stays a note (free tier); `perplexity/pplx-decider-flash-v1.2` joins the models to avoid for decisions.
- The voice-commands example tower maps the guided tour, and its voice guide lists `live_status` among its 20 tools (#275).
- Skills: tower first, then code (#291). The `flow-tower-squad` lead updates the tower that models the change (validated, committed) before the first task file, and checks it still matches after verifying; the kit's squad tower draws it. `flow-tower` and the full procedure end a new tower with `flow-tower audit` (findings fixed from the code or listed in the report) and offer `flow-tower-optimize`; a code change the user asks for afterwards starts from the tower, through the squad skill with the dev squad.
- Docs: onboard a teammate by sharing only the hub machine (PR #288). `docs/command-center.md` § Connect to it covers sharing one machine through Tailscale instead of the whole tailnet, the email Tailscale accepts, the login in `viewers`, the identity headers for shared-in users, the slow first page and that files show only with `share --files`; the satellite skill now says a teammate signs in with their own account and accepts the share (it said "the same account").

### Fixed
- Hub: a viewer opening a shared tower's file that its satellite did not send now reads `this file was not sent by the satellite: share the tower with --files` (404) instead of `file not shared with viewers`, which said nothing about the fix (#289).
- Library cards on a hub: the title no longer shares its row with the chips (machine, updated, MINE/EXAMPLE, live dot), which left it a few letters wide and split words mid-word; the chips sit on their own line under it, and a word breaks only when it alone is wider than the card (#279).

### Security
- Dependencies: zod 4.6.5 → 4.6.7 for [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) (high: validating an oversized constrained collection could exhaust memory), found by `npm audit` in the release gates.
- Hub: a remote viewer loads only the app's own assets (#287). The guard let a listed viewer's GET through to Vite, which served any file of the flow-tower checkout (`/package.json`, `/NEXT.md`, `/src/server/hub.ts?raw`, `/node_modules/.vite/../../package.json`). Now `src/server/viewer-assets.ts` allows the page, Vite's client, the `src/app` and `src/core` modules, the pre-bundled dependencies, style sheets and fonts, refuses `?raw` / `?url` reads of a source (also when hidden behind a second `?`, which Vite still reads as a flag) and any path with a dot segment, backslash or doubled slash, and answers the rest 403. `vite.config.ts` `fs.deny` also lists `flow-tower.local.json`, the checkout config that can hold a sender token.
- Hub: a viewer listed in `viewers` can open the files a shared tower references (#286, PR #285). Before, `/api/file` was refused to every remote request, so a teammate on the command center saw the map but not the prompts and scripts, even after `share --files`. A remote read is allowed only for towers a satellite shared (real root under the library's `towers/`, a symlink out refused) and only for the files such a tower points to, never a secret; the hub's own towers and other projects it serves stay unreadable remotely; requests on the hub machine itself are unchanged; voice and `/@fs` stay refused.

## [0.12.0] - 2026-10-21

### Added
- Ops fields `effect` (`read`, `reversible`, `irreversible`: what running a step changes) and `model_varies` (why an agent pins no model: picked at run time by design), and a `description` on `sandbox` (what enforces it). The audit reads them (#249).
- Share and unshare a tower with the hub from the interface (#266). On a satellite, each local library card has a Share with hub menu (not shared, towers only, towers and files); Settings › Sharing lists each share's folder, mode and state with Unshare, and Remove from config only when the hub cannot be reached. A local project with recent events that no share lists is named in Settings › Sharing and in the SAT chip's tooltip, since the hub lights only the towers that machine shared. Behind it, the local route `/api/sharing/towers` (loopback only) and `share-actions.ts`, which the `share` CLI now calls too. `share` without `--name` keeps the name a folder was already shared under (its tower may have been renamed since), and refuses a name another folder's share holds, which it used to overwrite on the hub.
- File viewer: SQLite databases and `.sql` schemas open as tables (#264). A database (recognised by its header, whatever the extension) is read with `node:sqlite` in read-only mode: a list of its tables (with row counts) and views (columns only: a view's query is never run), and the first 100 rows of the selected table, with keys, types and NULLs marked; a `.sql` file lists each table's columns, keys and references. The Tables/Schema switch (V) shows the schema text. Bounded for big files: 200 tables, 100 columns, 20,000 cells and 2,000,000 characters of text, counts capped at 100,000; a WAL database gets no side files. The chief-of-staff example ships a sample `ambient.sqlite3` with fictitious cards.
- Dev squad kit (#265): `flow-tower squad init <project>` sets the squad up in any git project (the runner copied into `tools/squad/`, a detected `squad.json`, a task template and a ready squad tower), `flow-tower squad key` stores the OpenRouter key in the user folder (`squad key status` says whether one is set), and the new `flow-tower-squad` skill is the lead agent's procedure. The runner reads per-project settings from `tools/squad/squad.json`: the stack line of the prompt, the check and test commands, the folders the coder may write, the review folders, the base branch, extra rules and the models; this repo ships its own, so nothing changes here.
- Role catalogue (#261): `skills/flow-tower-costs/catalogue.md`, the measured model pick and two alternatives from other families for every role a node can have, from a 968-run benchmark of 17 task sets on 2026-10-16 (results in `examples/model-benchmark/results/2026-10-16-roles/`). `models.mjs --role <id>` shortlists from OpenRouter's live list by what the role needs (output modality, tools, structured output, image or audio input), `--families <n>` keeps n per family ranked by weekly use, and it prints the catalogue's pick first. New role classes `decision` (fixed answers with probabilities, OpenRouter's Decisions API) and `rerank`; a `type: decision` node is now classed `decision`.
- Model benchmark: `bench.mjs` calls every endpoint a role needs (decisions, embeddings, rerank, image input, images, videos, speech, transcriptions), with checks `wer`, `wer-roundtrip` and `vision-judge` (a judge from another family than the candidate), and 11 new task sets (orchestrator, data, guard, decision, vision, image-gen, video-gen, tts, stt, embeddings, rerank).
- Example `ai-commercialista`: an AI accountant for Italian companies that cites every source, checks each citation against the text in force for the tax period, scans 2026 levers per profile (SRL, startup, startup innovativa, photovoltaic, employer, forfettario) and leaves every memo to a professional's signature (#228). It ships four benchmark task sets for its model roles (triage, abuse-of-law label, citation support, answers quoted verbatim from Normattiva text), listed in `examples/model-benchmark/categories.md`.

### Changed
- `flow-tower audit` reads facts the tower states instead of guessing, after optimizing the example towers turned up false positives (#249). AUD03 asks a gate for `exactly_once` and `effect: irreversible`; `effect: read` or `reversible` lifts the gate that sensitive data or user credentials would ask, a guard or memory that only holds such data is exempt, the gate is searched upstream (a human or an approval gates, an agent ends the search, a guard upstream is info instead of warning), and a sub-tower opened behind a human gate is gated from its entry on. AUD02 warns on a fan-out wider than 20 with no limits (a target with its own limits counts once), instead of any spawn. AUD04 accepts a single edge with a condition or to a node that branches, and skips towers that run no model; `decision.fail` is asked only of a decision that runs one. AUD07 skips nodes whose status is not active and reached humans and guards. AUD09 accepts `model_varies` and nested towers. AUD10 and the AUD01/AUD02 limits count the budget and limits of every tower that opens a sub-tower. AUD11 checks how much the sandbox isolates (none: warning; network or filesystem open: info). A return that closes a spawn or call is not a loop for AUD01. Role classes read role words in the id or label before spawn edges, so a reviewer that spawns is a reviewer. On the example towers: 114 findings before, 33 after (the rest are real or kept by design).
- Example towers use the model the per-node benchmark picked (`examples/model-benchmark/results/2026-10-16-tower-nodes.md`): the 30 switch rows in 18 towers, with each example's agent files, code, README and sample logs kept in step. Planners, writers, scoped coders and the browser-worker pre-submit verifier move from Opus to Sonnet; reformatting and note-merging from Opus to Haiku; summaries, doc writers, frame QA, the social-studio repurposer and scoped coders from Sonnet to Haiku; reviewers and the other verifiers stay on Opus. co-scientist's `gemini-2.0-flash`, no longer listed on OpenRouter, becomes `gemini-3.8-flash`; airline-support's `gpt-4.1-mini`, which the benchmark could not run under its no-training data policy, becomes `gpt-6-luna` (also its triage). The dev-squad `verifier.md` agent file now says Opus, as the tower and `src/config.ts` already did. A new guard task `airline-jailbreak` (2026-10-20) covers the jailbreak guardrail. Nodes with their own evals should confirm the switch on them.
- Example towers state the facts the audit reads: read-only and reversible tools and agents say so, the benchmark's candidate and verifier say their model varies, single-edge decisions carry their condition (#249).
- Tower optimizer: `check-quotes.mjs` finds a quote in a flow-style node and in the node's agent under `agents:` (#249).
- Dev squad: `pack.mjs --paths a,b` picks the folders the review diff covers (default: squad.json `review`), so a change under `examples/` or `docs/` gets a reviewed diff (#249).
- Dev squad: `tools/squad/cost.mjs` sums the current project only (the ledger records `project`; `--repo <path>`, `--all` for every project; entries from before count for flow-tower), and `ev.sh` finds the flow-tower CLI through `FLOW_TOWER_CLI`, `tools/squad/.cli` or PATH and stays silent without one (#265).

### Security
- Dev squad: `pack.mjs` reads review paths literally (`--literal-pathspecs`: a glob or a `:(magic)` prefix no longer widens the diff past the checked path) and leaves out of the diff any changed file that looks like a secret (`.env*`, `*.pem`, `*.key`...), naming it on stderr. Before, a tracked key under a review folder went into the packed task sent to the model provider (#249).
- Dev squad: the project's check and test commands no longer receive `OPENROUTER_API_KEY` (the coder writes the tests they run), and the runner refuses reads through symlinks that leave the repository (#265).

### Fixed
- `flow-tower export --pdf --level 3` no longer refuses a tower whose referenced files contain JSON: the raw-JSON check leaves out the appendix's printed file sources, which are the files' own content, and still reads the rest of the page (#277).
- `flow-tower audit --json` into a pipe no longer stops at 64 KB: it exits only after stdout is flushed. The tower optimizer's `snapshot.mjs` reads it through a pipe, so the "before" snapshot of a big tower failed to parse (#249).
- Model benchmark: `judge.mjs` runs `check: command` tasks on Node 24, which dropped `--experimental-permission`: it uses `--permission` when the running Node accepts it. Before, every command check failed with "bad option" and was counted as a wrong answer (#256).
- `flow-tower check-example` no longer reports `ft_` inside a word (`draft_for_professional_review`) as a token, nor a `/home/` or `/Users/` segment inside a URL path as a home folder; a home path after `-` (`${VAR:-/home/x}`), `../` or `file://` is still reported (#229).

## [0.11.0] - 2026-10-15

### Changed
- The 3D figures of `flow-tower export --pdf` and `flow-tower report` use the GPU when there is one (#209): one launcher (`src/cli/browser.ts`) starts Chromium with GPU flags, reads the WebGL renderer, and falls back to software WebGL (SwiftShader) when the renderer is software, the probe times out, or the GPU launch fails; it prints which one it used. `FLOW_TOWER_GL=gpu|software` forces the choice. On a laptop with an Intel Iris Xe the dev-squad level-3 export went from 72 s to 16 s.
- e2e: `FLOW_TOWER_E2E_GPU=1` runs the Playwright project with the GPU flags, for machines that have a GPU; CI stays in software (#209).
- `validate` warns when a node description is over 400 characters or a layer description over 300: the first sentence says what the node does, details stay in its files. docs/what-goes-where.md and docs/schema.md state the limits; the example towers were shortened to fit (voice-commands, team-hub, command-center, dev-squad; the longest was 1240 characters).

### Fixed
- `flow-tower export` kills its server and removes its temporary user folder even when the browser launch throws (#209).
- `flow-tower service` on a real systemd desktop (#194, found in #181): a `systemctl --user stop` no longer leaves the unit `failed` (the server's 130/143 exits are declared as success); `service uninstall` also clears a failed state, so no `not-found failed` unit stays listed; `service status` on a failed unit points to `journalctl --user -u flow-tower`; `service install` says when the library is empty (the service cannot start) and names entries gone from disk.
- The unit's `ExecStart` names the `node` on PATH that is the running binary (`/usr/bin/node`), not the versioned file it resolves to (`/usr/bin/node-24`), so a Node major upgrade does not break the service; only absolute PATH directories that group and others cannot write are trusted. The `loginctl enable-linger` hint is shown only outside a graphical session (#194).
- The 3D figures of the tower document never drew in Google Chrome (the browser, `flow-tower export --pdf` without Playwright's headless shell, and the e2e suite): Chrome stops animation frames in an off-screen or hidden iframe, so every snapshot timed out and the document never got ready. The snapshot iframe now stays on screen, inert and out of the tab order, under an opaque veil; both are hidden in print (#181).
- e2e: the referenced-files check skips an optional file per node, so one node's optional entry no longer hides a file another node requires (#181).
- Library: long project names on the cards are no longer cut to one line with an ellipsis (#211): they wrap, up to 3 lines, and the chips stay on the first line. At 1440 px four example names were cut ("Sales Pipeline: prospect to invoice", "A2A Purchasing Concierge", …); now none is, at any width from 390 to 1920 px.
- The HUD tooltip always fits inside the window: it measures itself and goes below, above or beside its anchor, so a long node description in the right node list is no longer cut off at the bottom or squeezed into a narrow column.
- On a remote view of a hub the MIC is hidden, and V says that voice runs on the machine serving the page (open the tower in your own Flow Tower), instead of "this page cannot reach" the server.
- Hub budget alerts below one cent show their amounts with 4 decimals instead of "$0.00 of $0.00" (#211).
- The hub's test alert is sent with rule `test` instead of `silent`, so a webhook receiver can tell it from a real alert (#211).
- `flow-tower share` names a new share after the tower's `name:` (as a slug) when the folder holds one tower file, so towers kept in folders called `tower` no longer all share as `tower`; `--name` still wins and existing shares keep their name (#211).
- `flow-tower token add` and the Admin tab say "replace 127.0.0.1" only when no `url` is configured: a hub that sets a loopback `url` on purpose (one host) no longer gets the tailnet hint (#211).
- `flow-tower connect` suggests `hooks install` only when no harness is wired on this machine; otherwise it names the wired ones and points to `hooks status` (#211).
- `flow-tower guide` (and the skill's procedure.md) names the real checkout command instead of a literal `node <path>/bin/flow-tower.js` (#211).
- The server no longer prints Node 22's `ExperimentalWarning` about SQLite when it opens the history DB; every other warning still shows (#211).
- docs/getting-started.md writes the `copy` and `library` commands as `node $FT/bin/flow-tower.js …` like the rest of the page, so they work without `npm link` (#211).
- Hub › Machines shows one row for a sender id that was revoked and added again, instead of two rows with the same data (#211).
- Without a GPU (software WebGL such as SwiftShader) the 3D view starts in eco quality: post-processing drew a dark rectangle over part of the tower there, and it is the slowest path anyway; a quality set in the URL or in Settings still wins (#211). The automatic pick is not saved as a preference, so a browser that gets a GPU later starts in balanced again.
- `npm run simulate` prints where it sends (the URL and why: `--url`, the running library, or the default port) and says so instead of a stack trace when nothing answers there (#211).
- The white corner marks of the node list, the layer list, the legend, the validation panel and the shortcuts dialog stay on the panel's frame: these panels now scroll an inner element, so the corners no longer scroll away with the rows.
- The command-center kit's systemd unit declares `SuccessExitStatus=130 143`, like the user unit of `service install` (#194): without it `systemctl stop flow-tower` left the hub `failed`. The example towers that map Flow Tower itself (team-hub, voice-commands, command-center, the e2e-sweep sub-tower) and examples/README.md match this release's code.

## [0.10.0] - 2026-10-13

### Added
- Hub › Admin (#93), on the hub machine only: add a sender (token and connect line shown once), pause, resume, revoke by typing its id; viewers; cadence per sender; budgets; alert switches; retention days and delete-before with a preview count. Every change writes a line to `admin-audit.jsonl` (0600, never a token); remote requests get 404. The privacy profile wizard waits for #85.
- Hub alerts (#94): an always-on machine gone silent, monthly spend at 80% / 100% of a budget (USD, per project or global), an error spike (over 3× the 7-day hourly median, at least 5), a token used from a new host. A `⚠ n` pill in the top bar and the library header opens Hub › Alerts; ack and snooze (1 h / 1 d) from the hub machine only. Rules switch off per name in `config.json` `alerts`; `budgets` are documented as USD, the history's currency.
- Schema: a `files` entry can be `{ path, optional: true, description }` for a file a run writes: while it is missing, `validate` and the PDF checks stay quiet and the Inspector shows it as "not generated yet". The report-studio example uses it for the tower-documentation PDF (#137).
- The satellite relay recovers by itself (#188): `connect`, a new token or a role change apply to a running library within 5 s (no restart); a refused or paused token keeps the queue, asks again every 30 s and delivers the queue on the first accepted answer; Send test asks at once. The hub tells a paused machine apart (`401` with `state: "paused"`, shown as `held` / "paused by the hub") from a refused token, without telling a wrong secret whether an id exists. The library prints one line per relay state change.
- `flow-tower hooks install` (#189): one command wires Claude Code, Codex, Pi and Hermes on this machine (or a project with `--project`), on the port of the running library; it keeps the user's own hooks, backs up each changed file, and replaces older hand-made Flow Tower entries instead of duplicating them. `hooks status` shows where they are wired and flags a stale port or Node path; `hooks uninstall` removes only Flow Tower's entries. `connect` ends with the hint. Replaces the 11 hand edits the satellite setup needed.
- Shared towers are validated (#190): a tower with an error is not sent and the hub keeps the last valid version (it also refuses a structurally broken upload with 422). The teammate sees `1 tower not sent` on the SAT chip and each shared tower's state in Settings › Sharing, including a warning when a sync removed nodes that events may still name. The hub card says `updated <time> ago`; files a share does not carry (missing, or outside the share folder) are info on the hub, not errors. `share --files` carries the agent folders a tower references (`.github/`, `.claude/agents|skills|commands/`, `.agents/`, `.codex/prompts/`); `share` no longer adds a folder already covered in the library.
- Hub alerts reach the lead outside the tab (#191): the hub checks the rules every minute and sends each new alert, and its clearing, to an optional webhook (`notify`: ntfy, Slack, Telegram or JSON; set and tested from Hub › Admin › Notifications, url masked, never logged); Hub › Alerts can show browser notifications. A new `errors` rule fires when a machine sends 3 errors in 15 minutes (`alertThresholds.errors`), so a new team sees its first failures without a week of history.
- Harness parity (#196, #5): `tests/harness-parity.test.ts` replays one session through every adapter (Claude Code, Agent SDK, Codex, Pi, Hermes, emit), checks the normalised events and that one `match:` rule lands each harness's shell call on the same node; what a harness cannot send is declared with its reason (table in docs/realtime.md). Pi was checked with a real run (extension and `--mode json`): JSON mode now keeps the session id on every line, drops streaming chunks, shows tool results as text and usage with the model and token detail. The Agent SDK integration also sends SessionStart, SessionEnd and Notification.
- Hub › Now answers who, where and what (#192): one row per machine and session with the tower and node it works on, its state, and the last error (node or tool and age, never event text); a click opens that tower on that node. The library header shows `● n working`. Consistent signals: the tower file's validation chips read `YAML n ERR/WARN`, a red `LIVE n ERR` counts live errors, a failed tool shows ✕ in the feed, `HUB n/m` counts active senders only, `token add` refuses an id in use, CLI token changes are written to the admin audit log (`via: cli`), and the Live feed sits beside the Hub panel instead of under it.
- A team without Tailscale has one documented route (#193): `integrations/hub/Caddyfile.hub` puts Caddy in front of a full hub (events, heartbeats, OTLP and shared towers; the owner views over SSH), with steps in the kit README. The CLI's hints print `node <checkout>/bin/flow-tower.js` when `flow-tower` is not on PATH; `token add` prints the connect line for the other machine; the hub warns about the kit's `example` placeholders left in config.json; `copy --list` marks the examples that point at this repo; the library footer says how to add towers in a library or on a hub.
- `flow-tower service install|status|uninstall` (#194) keeps the local library running at login (systemd user unit on Linux, launchd agent on macOS), so a teammate's events are not lost when they forget to start it; `connect` suggests it when no library runs. On a satellite, `emit` posts to the running library, falls back to the hub when the library refuses the connection, and posts straight to the hub when no library is recorded: never to a default port (a test event on the test server reached another server that way before the fix).
- Second newcomer dry run fixes (#206): Hub › Admin PAUSE and RESUME work (they got 415); on a hub a teammate's events light only that teammate's shared towers and the hub's own, never another teammate's; the main agent is `main` in every harness, so one `agent:main` rule fits all; Hub › Now follows the session (`idle` after the agent stops, `ended` after the session, then dropped); `H` opens the Hub panel on the first load (the library filter no longer takes the focus; `/` does); `service install` refuses a port a library already uses and `service status` tells an installed unit that is not running; the hub card says `newer version not sent` when a teammate's latest save was refused; the kit lists the full-hub Caddy route in step 4 and says to create a token before a hub without viewers starts.

### Changed
- Example towers follow the team-UX work (#187-#196): `team-hub` gains the local port file and stream ids, `hooks install`, `service install`, the relay supervisor, the share sync and the hub's shared-towers guard, the alert webhook and the Now view (36 nodes, audit clean); `command-center` shows the four teammate steps for any harness, Caddy for a team without Tailscale (`deploy/Caddyfile.hub`), the alert webhook and the token approval; `dev-squad`'s coder never rewrites an existing test file, an empty grader answer is never a pass, and the verifier holds a user-facing change no test exercises end to end.
- Docs: `docs/architecture.md` is split into four maps that each load whole: core, documents and reports (`architecture.md`), server and hub, CLI, app. docs-qa Q24 (which file owns the per-sender tokens) passes again, 3/3; the docs-qa report is refreshed: 28/31 (#143).

### Fixed
- Hub alerts could not see hook errors (#187): history dropped every `tool.end` as a replay of its `tool.start` (same call id), and `kind: error` events were stored without an error status, so the error spike never fired. Both now count.
- Hub › Admin showed `always-on` for a sender with no cadence, while the alerts treat it as `on-demand`; it now shows what applies, and a new sender starts as `on-demand` (#187).
- `emit` and `npm run simulate` post to the server the user folder runs, on whatever port, instead of 5317 when no `--url` is given: a satellite's SessionStart hook could reach another server on 5317 (#187). The `copy` hint no longer prints a 5317 URL.
- Two e2e tests were wrong: the `/api/file` check asked for `optional` files not generated yet (#137), and the voice hub-phrase test faked a hub without answering the alert pill route added by #94.

## [0.9.0] - 2026-10-13

### Added
- Tower optimizer (#173): `flow-tower audit <tower> [--json]` prints an inventory, deterministic best-practice findings AUD01-AUD11 tied to nodes (loops without limits, orchestrators without a cap, irreversible actions without approval, decisions without a fallback, outputs without evals, overloaded agents, dead ends, deep nesting, unpinned models, no system budget, code without a sandbox) and the role of each model node with the OpenRouter categories to shortlist from. `docs/best-practices.md` explains each rule with sources. The `examples/tower-optimizer` tower draws the six-phase method, with a review rubric, a role table, scripts for a before/after snapshot and compare, and real reports on dev-squad. New skill `flow-tower-optimize`, installed with the others.
- Report studio (#174): `flow-tower report <type> <input> [--source f]... [--drafts d.json] [--html f] [--out f.pdf] [--list]` makes a professional PDF from the user's sources. Types are plug-ins in `src/report/types`: `security-assessment` (severity from CVSS v4.0 bands), `project-status` (RAG), `postmortem` (SRE-book structure, computed times), `cost-review` (FinOps reporting, variance flags) and `tower-documentation` (runs `flow-tower export`). Facts come from code; drafted prose is optional, marked, cited and digit-free; blocking checks run before any file is written. `examples/report-studio` (tower, samples, PDFs, page-review checklist), `docs/reports.md` with sources, and a `flow-tower-report` skill.
- Squad: each step's `Files:` line is checked against its changes (`tools/squad/files-check.mjs`): a listed path the step did not touch makes it RED, even with green tests. Coders end their report with `Known gaps:`, printed under each step. The coder prompt warns that `page.evaluate` code is plain JavaScript (#176).
- Squad: a pace setting (#169). `run.mjs --oneshot` and `--batch` answer a reviewer or security task in one request with no tools; `--batch` goes through the OpenRouter Batch API (about half price, always deleted once read) and falls back to a oneshot when the model has no batch endpoint. `SQUAD_PACE` picks the review mode: `now` (tool loop, default), `relaxed` (oneshot), `overnight` (batch); the coder always runs the tool loop. `tools/squad/pack.mjs` builds such a task with the brief, the diff and the files embedded. Ledger lines record the `mode`.
- Library: each card names its source (THIS HUB, or the device that shared it with `flow-tower share`), and a FROM row filters by device, with an online dot and the choice kept in the URL (`?source=`); voice `library_filter` takes a `source` (#165).
- Hub: one-step connect on a tailnet. `flow-tower connect https://<hub>.ts.net` without `--token` asks the hub (`POST /api/hub/enroll`), which mints the machine's token for a tailnet login listed in `viewers` (a `*.ts.net` Host behind `tailscale serve`; never a tagged device, a missing login or a non-tailnet hub). The machine name defaults to the hostname; the same login reconnecting rotates its token, another login gets a 409 (#164).
- Hub: tower sharing. `flow-tower share <folder> [--files]` uploads a tower to the hub, which writes it to `towers/<machine>/<name>/` in its library and reloads; YAML only by default, `--files` adds the referenced files inside the folder (text types only, never secret-looking names or symlinks out of the folder). `unshare` removes it, `share --list` shows the shares, and the local library re-sends a shared tower within ~15 s of a change (`/api/sharing` reports `towers`) (#164).
- Skills: `flow-tower-satellite` is rewritten as a guided, one-question-at-a-time walk-through of connect and share, with one fix per known error (#164).
- Community: `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1), YAML issue forms for bug, feature and example with Discussions and private advisories as contact links, and `SUPPORT.md` (#122).
- CLI: `flow-tower --version` prints the installed version (#122).
- CI: a job checks the DCO sign-off on every commit of a PR, and a step runs `check-example` on the example folders a PR adds (#122).
- Squad: `tools/squad/cost.mjs <issue>` prints an issue's total cost from the local ledger, and step commits carry a `Squad-Cost:` trailer (#156).
- Voice: "cosa sta succedendo?" / "what is happening?" calls the new `live_status` tool: errors, running and busiest nodes of the last 10 minutes (on a hub, machines running or silent), metadata only; it selects the node in trouble (#160).
- Hub: live chips name the machine a node runs on (`Triage · Bash @laptop`), and library cards list the machines that sent events for a project in the last 15 minutes (#95).
- Tower documentation as PDF (#65): the PDF button (or `D`) and `flow-tower export <tower> --pdf --level 1|2|3` print a project as an audit-style report. The PDF opens with a cover, a document control page with a sha256 fingerprint and no date, so the same tower always gives the same file, and an executive summary of counts. It covers every tower and sub-tower of the project, each with a 3D snapshot and its infographics: a layer-to-layer matrix, layer composition, edges by kind, most connected nodes, governance coverage, runtimes and models by layer, and a sub-tower tree. Each layer gets its diagram, a node table with refs (`N-L01.03`) and its connections. Level 3 adds node cards, validation findings (`V-01`) and an appendix with the full text of every referenced file. Every word comes from the tower: the content is built by deterministic code, with no generated text. The CLI writes the file only when its blocking checks pass: every tower, layer, node and file present, counts matching, no dead link, no raw JSON, the page fully rendered. Chrome prints it with a Flow Tower letterhead in the page margins, bookmarks and a tagged PDF.
- PDF level 4 (#65): one document for several projects, a library cover with the project count and totals, a contents list, then each project at overview level. `?doc=library&level=4[&projects=a,b]` in the app, a fourth entry in the PDF menu when the workspace has more than one project, and `flow-tower export <dir> --pdf --level 4`, which runs the checks per project. Anchors are project-prefixed, so ids stay unique.

### Changed
- Squad: `tools/squad/steps.sh` runs on bash (no zsh needed) and takes the Node binary from `NODE` (#176).
- Hub: a hub with `viewers` may start without any token, since enrolment mints them (#164).
- Command-center kit: the systemd unit and docker compose let the hub write `towers/`; README step 5 is connect and share, `token add` stays for CI and non-tailnet senders (#164).
- `CONTRIBUTING.md` covers issue first, fork workflow, Conventional Commits, DCO sign-off, review, inbound = outbound licence, AI-assisted contributions and SemVer (#122).
- `SECURITY.md` lists supported versions, what to include in a report and the response time (#122).
- The PR template is the only checklist and gains AI assistance and Example tower blocks (#122).
- The `flow-tower-contribute` skill starts from an issue, adds a CHANGELOG step and sign-off, and runs four more anonymisation checks (#122).

### Fixed
- Squad: `run.mjs --write tools/squad` kept the folder as `toolssquad` (the `/` was dropped), so the coder could not write there; write dirs keep `/`, and absolute or `..` dirs are refused (#176).
- Hub: a remote viewer's page no longer fills the console with 403s: `GET /api/sharing` answers a remote viewer a quiet `{ state: 'off' }` (writes stay refused) (#166).
- Hub: the dev server warms the app at start (Vite `server.warmup`), so the first page over a tailnet skips a cold cache (about 45 s before) (#166).
- Library: a card footer with ERR, WARN, age and usage stays on one line; the usage is cut with an ellipsis (#166).
- Command-center kit: the systemd unit runs Node 22 from `/opt/node22` (Ubuntu 24.04's `/usr/bin/node` is Node 20) and can write `node_modules/.vite-temp`, without which it failed at start; the README installs the official tarball with a SHA256 check, and covers the one-time Tailscale Serve admin step and testing from another tailnet device (#166).
- `check-example` accepts every reserved example domain (RFC 2606, RFC 6761) (#122).
- The server no longer grows until out of memory in long sessions: it loads its Vite config once, so edits to its own source no longer restart it in-process, which leaked the previous server each time (upstream Rolldown #10887) (#99).

## [0.8.0] - 2026-10-12

### Added
- Model benchmark (#149): `--warm` repeats each run on the same session to price a warm cache, and `--batch` runs single-step public tasks through the OpenRouter Batch API at about half price; the cost modes are in `examples/model-benchmark/README.md`.
- Voice (#145): "scorri giù" / "scroll down" (and "scorri su", "vai in fondo", "vai all'inizio") pages the open file viewer; "apri l'hub" / "open the hub" ("mostra le macchine", "chiudi l'hub") opens the Hub panel on its Now or Machines tab; "mostra solo gli agenti" / "show only agents" keeps one node type on screen and "mostra tutto" / "show everything" shows them all again; all are fixed phrases the parser handles locally. The voice agent gains five tools (`scroll_file`, `hub_panel`, `filter_nodes`, `library_filter`, `compare_nodes`), and the action execution lives in `src/app/voice/actions.ts`.
- Command-center and satellite skills (#148): `skills/flow-tower-command-center` walks an agent through the hub side and `skills/flow-tower-satellite` the sender side; both are routed from `CLAUDE.md`, [docs/command-center.md](docs/command-center.md) and the README.
- Model benchmark (#105): `bench.mjs` and `judge.mjs` light the model-benchmark tower live with `--url` (metadata only); the first full run (2026-10-11: 8 models, 5 categories, 240 runs, $0.19) with blind scores from two verifier families is in `examples/model-benchmark/results/`, and its picks per category are in the cost skill reference.

### Changed
- Anthropic models get `cache_control` breakpoints on the squad, the voice agent and the model benchmark (#149), so their prompt prefix is cached.
- `bin/flow-tower.js` is closer to the 400-line rule (519 → 426 lines): the TypeScript subcommand dispatch moved to `bin/commands.js` and the `init` starter to `bin/starter.js`, with no behaviour change (#126).
- The dev squad codes with `anthropic/claude-haiku-5.5` (was DeepSeek 4.1 Flash): in a field trial on #126 it took 11 steps and $0.016 against 36 steps and $0.048, with the cleanest result. GLM 5.3 FlashX stays the reviewer (3 steps on the same PR; Gemini Flash Lite missed the finding), DeepSeek 4.1 Flash audits security. `CODER_MODEL` overrides; the dev-squad example follows (#105).

## [0.7.0] - 2026-10-11

### Added
- Voice: "chiudi il file" / "close the file" closes only the file viewer and keeps the node selected (agent tool `close_file`), #128.
- Voice (#130): "apri il suo file" / "open its file" (and "apri il file 2", "open the second file") opens a numbered file of the selected node, and "il prossimo" / "next" (or "il precedente" / "previous", "file successivo" / "next file") steps through the file viewer, the last list shown or the nodes of the layer in flow order; all are fixed phrases the parser handles locally even with the agent on.
- Hub panel (#92): press `H` on a hub for the Now tab (who runs what right now) and the Machines tab (every sender the hub trusts); a `HUB n/m` top-bar pill (senders seen in the last 5 min / active tokens) and a `READ-ONLY` pill for a remote viewer, fed by `GET /api/hub/machines` and `GET /api/hub/me`.
- Your own library (#121): `flow-tower library add|list|remove` keeps your towers (a `*.tower.yaml` or a folder) as a list of paths in the user folder's `config.json`; `flow-tower library [--with-examples]` serves them and badges each card MINE or EXAMPLE. A path inside the flow-tower checkout is refused under `examples/` and warned elsewhere, so your towers stay in your own projects; the `flow-tower-my-library` skill walks an agent through it.
- Updates (#141): the top bar shows a small `↑ vX.Y.Z` chip when a newer release exists, and Settings › Updates shows the installed version, the last check, a `Check for updates` button (a forced check, one real GitHub call a minute at most) and the copyable local update command; the update steps live in [docs/getting-started.md § Updating](docs/getting-started.md#updating).

### Changed
- Docs and skills say "examples gallery" for the public `examples/` set, and keep "library" for the user's own set (the Library view, `flow-tower library`), so the contribute skill no longer triggers on "add my tower to the library" (#136).

### Fixed
- The live feed's **Tower** scope now keeps events that land in the tower on screen **or in any of its sub-towers**, like the usage header and the scene; when it is empty but the library is not, it says how many events are elsewhere instead of showing nothing (#136).
- A busy port fails fast with `port <port> is in use: another server runs there (maybe another flow-tower). Use --port <port+1>, or stop it.` and exit 1 instead of silently binding the next port (which shared the requested port's Vite cache dir and left the user on someone else's tower); the banner now names the URL, and the port is strict (#136).
- `examples/docs-qa` resolves the OpenRouter key the way the squad runner does (environment, user folder key file, git-ignored `.env` of the checkout, then the main checkout's for a worktree) and fails fast with one line and exit 2 before the first question when there is none (#123).
- The squad runner (`tools/squad`) works from a worktree: the key lookup also finds the git-ignored key file of the main checkout (a worktree has none), and `steps.sh`'s `<write-dirs>` argument may be comma-separated (same as `run.mjs --write`); the CLI tests ignore an exported `FLOW_TOWER_*` environment (#75).
- `validate` (and the loader) reports a node `files` entry that is a folder like a missing file (`files entry "<path>" is a folder; list the files inside it instead`), instead of accepting it and letting `/api/file` answer 404 in the app (#118).
- Markdown tables in the file viewer are readable again: cells wrap at word boundaries instead of `overflow-wrap: anywhere`, which dropped a cell's min-content width to one character and squeezed every column to that; headers stay on one line, and a wide table scrolls sideways (#133).
- `docs/voice.md` documents crackling spoken replies on Linux with PipeWire under load (rising xruns in `pw-top`) and the `pw-metadata ... clock.force-quantum` workaround (#136).
- Events dropped as invalid or outside the ±24 h window now leave a warning in the server log (one line per reason at most every 10 s, with the count and the field path, never the value), so a sender learns why its events vanished; the response stays an empty 204 (#136).
- Timing tests wait for the condition (`vi.waitFor`) instead of a fixed delay, so a busy machine no longer turns them red (#131).

### Security
- KaTeX 0.16.47 → 0.18.7 (Dependabot alert, low), pinned with an override so rehype-katex and remark-math use the same copy (#119).

## [0.6.0] - 2026-10-11

### Added
- Two skills (#116): `flow-tower-use-example` (copy an example with its folder and adapt it) and `flow-tower-contribute` (anonymise, pre-flight and propose a tower for the library), backed by `flow-tower copy` and `flow-tower check-example`; `install-skill` installs all four skills.
- OTLP receiver accepts `Content-Encoding: gzip`; sample per-host OTel Collector in `integrations/otel-collector/` (host/user tags, prompt fields stripped, disk queue while offline) (#81).
- Identity on every event (#82): `user`, `host`, `runtime`, `project` and `session`, filled from the source's own attributes, else (for a local Flow Tower only) from the machine; fields clipped to 200 characters. `flow-tower emit --user --machine --runtime --session --project-name` set them explicitly.
- Hub mode (#83): `flow-tower serve --hub` lets remote machines ingest with a token and listed tailnet viewers watch read-only; per-sender tokens (`ft_<id>_<secret>`, only the hash stored) managed with `flow-tower token add|list|revoke|pause|resume`; `--allowed-host <name>` for the name a proxy or tailnet uses; `--ingest-only` serves nothing but the ingest routes. Per-sender rate limit, event-id dedupe that keeps a tool's start and end, ±24 h timestamp window.
- History in SQLite (#84, Node >= 22.13): content-free rows in the user folder; raw events kept 14 days (`FLOW_TOWER_RETENTION_DAYS`, clamped 1–21), hourly rollups 90 days, daily rollups 13 months; `GET /api/history` and `/api/history/info`; `flow-tower history export|delete|info`.
- One config file (#90): `~/.config/flow-tower/config.json` (or a git-ignored `flow-tower.local.json` in the checkout) for hub and emit settings, with flags > environment > config; `flow-tower config path|show`; `config.example.json`. A file that holds a token must be owner-only (0600): `config show` warns otherwise.
- Satellites (#91): `flow-tower connect <hub-url> --token <t>` writes `role: "satellite"` into the user folder's `config.json` and sends one heartbeat; a local library then relays content-free events to the hub (bounded queue of 5000, oldest dropped, a revoked token stops it), with `GET /api/sharing` on the satellite and `GET /api/hub/satellites` on the hub. `paused: true` in `config.json` (or Settings › Sharing › Pause) stops the relay and empties the queue; a SAT chip in the top bar shows the relay state.
- `examples/team-hub` (#98): a dogfood tower of the hub architecture (senders, guard and tokens, ingest limits, identity, history, config; planned views dashed).
- Onboarding and just-in-time docs (#101): `docs/getting-started.md`, `docs/command-center.md`, `docs/voice.md` and `docs/hub-reference.md`; README quick start in three paths; every doc opens with what it covers and where to go instead; each fact lives in one place; CLAUDE.md routes the new task areas.
- `examples/command-center` (#104): a self-contained hub deployment kit as a tower (machines, transport, hub service, library, viewers) with ready deploy files (systemd, compose, Caddy, hub and satellite configs).
- `model-benchmark` example (#108): the method #105 uses to pick models per role, as a tower (8 layers: categories, task sets, candidates, runner, measurements, judges, analysis, outputs) with runnable scripts. `bench.mjs` (OpenRouter tool loop, session per run, `require_parameters`, `data_collection: deny`, timeout + one retry; `--dry-run` needs no key), `judge.mjs` (deterministic checks, model code under the Node permission model, a blind rubric sheet), `report.mjs` (median and spread, cost per correct answer, warm starts). Two real tasks each for coder, reviewer, security, intent and doc-writer.
- `examples/docs-qa` (#110): a dogfood docs Q&A bot over this repo with just-in-time routing (no embeddings), a citation guard and a 24-question eval whose failures are doc gaps; `answer.mjs` and `eval.mjs` (OpenRouter, `--dry-run` offline). CLAUDE.md routes "how the hub works inside" to `examples/team-hub`.
- The dev-squad runner is kept in the repo (`tools/squad/`, #113): `run.mjs` drives a coder, reviewer or security pass through OpenRouter (tool loop, cost and cache reporting, low effort, `require_parameters` and data collection denied), `steps.sh` runs a chain of small task files with one commit per green step, `ev.sh` posts the run to a live tower. No absolute paths and no secrets: the repo comes from `--repo` (default the git root), the key from the environment or the user folder's key file, the session trailer from `SQUAD_TRAILERS`. README with the roles, how to write a task, and the #75 field findings.

### Changed
- Node >= 22.13 (`engines`), for `node:sqlite` (#84).

### Fixed
- Telemetry docs (#81): Claude Code's telemetry variables and Codex's `[otel]` block must be set at user level (`~/.claude/settings.json`, `~/.codex/config.toml`), managed settings or the shell; project settings are ignored.
- Hub dedupe keeps a tool's start and end (#83): `tool.start` and `tool.end` share a call id, so every end was dropped; the key now includes the kind.
- The config's `token` is a sender credential (what `emit` and a satellite send), never the server's own secret (#90).

### Security
- Hub (#83): a presented token is always checked; local hooks need none; remote requests may only ingest or view (`/api/file`, `/api/voice` and writes refused); WebSocket gated; OTLP receivers rate-limited; Tailscale identity trusted only through the local proxy.
- History (#84) and the relay (#91) copy an allow-list of content-free fields: no prompt, response, path, command or message ever reaches the DB or the hub. Tokens are never printed or reported in state.

## [0.5.0] - 2026-10-10

### Added
- `flow-tower-costs` Agent Skill (`skills/flow-tower-costs/`): optimize model cost and latency of a mapped agent system: inventory from the tower, current OpenRouter prices (`models.mjs`, no key), benchmark on real cases, levers (caching, effort, escalation), field results from #70.
- Faster first audio (#70): when an agent turn has said nothing 600 ms after the end of speech, a short cached acknowledgement ("Un attimo.", "One moment."; es, fr, de, pt too) plays through the reply player, rotated and once per turn. Phrases are synthesized once when the mic starts; language from the transcription, else Settings, else the browser. Time to first audio: 1.9–2.9 s → 0.60–0.65 s. The journal adds `firstAnswerMs` (first real sentence); `firstAudioMs` counts the ack.
- `dev-squad` example, from a field run on #68: personal data counts as a sensitive area (a full route in a sensitive area gets risk high, so its plan needs a human sign-off), and the maintainer can approve a plan with changes (`/squad approve <notes>`); parts moved out of scope become follow-up issues through the new `file_followup` tool.
- Voice journal and self-improvement (#68). Opt-in, text only, never audio: each turn records what was heard, what happened and how it went. Outcomes are corrected from what you do next ("no, …" = corrected, "back" right after = undone, stopping a reply with Esc or by voice = interrupted). After 20 new turns a review runs when the microphone turns off (about a cent with the default model): an LLM proposes aliases for misheard names (only real names on screen), rules for the agent and reply style. Nothing applies until accepted. Accepted aliases rewrite the transcript before the parser and the agent; accepted notes join the agent's prompt. The caption shows how many suggestions wait.
- Settings → Voice → Learning: the journal toggle, last-7-days stats (turns, not understood, corrected, interrupted, answer time, cost), suggestions to accept or reject, what was learned (removable one by one), **Review now** and **Forget everything**.
- E2E of the voice path (`e2e/voice.spec.ts`): transcripts go in through `__flowTower.hear()`, OpenRouter is answered by route interception (no cost), and the journal goes to a temporary `FLOW_TOWER_HOME`.

### Changed
- The voice agent now runs on `google/gemini-3.5-flash-lite` (was `google/gemini-3.1-flash-lite`): in a benchmark of six models on the real tool loop it gave the first real sentence in 1.8 s instead of 2.4 s, every answer right in two steps, for about $0.0006 more per turn (`examples/voice-commands/options/llm-intent.md`). `FLOW_TOWER_AGENT_MODEL` still overrides it.

### Fixed
- Update check: a cached "latest release" older than the running version is ignored, so `/api/version` no longer reports an older release for up to 24 h after an update, and a newer release is noticed at once (#71, reported by @CryptoLordHodlerSqvad).
- A `node_modules` symlink committed by mistake in the previous fix is gone, and `.gitignore` now ignores `node_modules` as a file too (a checkout replaced the local dependency folder with it).
- Voice no longer answers itself through laptop speakers (#72). Half-duplex by default: a clip recorded while a reply plays, or within 700 ms after, is dropped before transcription (no cost, no loop). **Settings → Voice → Interrupt by voice** (off by default, for headphones) brings barge-in back. The echo filter judges a clip by when it was recorded, not when its transcript returns. Esc stops a reply first and keeps the mic on; V and ✕ stop it too.
- A laptop fan no longer opens clips by itself (#73). Speech is detected on the 300–3400 Hz spectrum, divided bin by bin by a noise floor measured 200–700 ms after the mic opens: a voice is louder than the floor and peaky, a fan is flat. **Settings → Voice → Microphone sensitivity** (Low for noisy laptops, Normal, High for quiet rooms). Transcripts that are only Whisper's noise text ("Grazie.", "Thank you.", subtitle credits) are dropped.
- Voice robustness (#74): spoken replies are synthesized one or two sentences ahead, not all at once, and a 429 is retried once, so long replies no longer lose sentences; a chat stream that fails after its headers ends cleanly; a review reads the oldest 200 new entries first, so none are skipped; aliases on short or common words ("il", "the", "open") are refused; the suggestions chip shows right after a review at mic off; the 7-day stats show % undone.
- Voice review round (#68): Esc while a reply is still being written silences the whole turn and journals it *interrupted*; one "speaking" state (from the first sentence until the last one plays) drives the caption, Esc and the half-duplex gate; a command spoken in the 700 ms after a reply shows once "Wait a moment after the reply, or press Esc to interrupt it."; calibration keeps the per-bin minimum, so speech in the first 0.7 s is no longer learned as noise; aliases that are part of a real name are refused and never rewrite inside a name; commands starting with "non …" ("non mostrare…") are no longer taken as corrections; a failed audio sentence cannot leave the mic deaf.
- Voice review round 2 (#68): Esc while a reply is still being written also stops the turn's tool calls, so nothing moves the view after it, and the caption says "Stopped"; a sentence whose speech takes over 8 s is skipped, and a reply the browser refuses to play (autoplay blocked) ends at once, so the mic is never left deaf; with Interrupt by voice on, only clips over audio actually coming out of the speakers go through the barge-in rule, so a command spoken while the first sentence is still being synthesized is handled normally; one automatic review runs at a time, and a failed one waits for 20 more turns (it may have been paid); calibration keeps a ×1.5 margin over the measured minimum, so a fan wobbling just above it does not open clips; corrections that Whisper opens with quotes or punctuation («No, quello») are recognized.
- Voice journal, verifier pass (#68): the automatic review counts unreviewed turns on the server, so reloading the page no longer resets it; each turn also records transcription time and cost, the focused layer, the selected node and the language, and the stats show transcription time and cost per turn (cost now includes transcription; speech synthesis reports no cost).
- Opening a folder whose symlinks loop back (`a -> ..`) no longer hangs the tower scan: folders are walked without following symlinked folders.

### Security
- `voice-journal.jsonl` and `voice-memory.json` are git-ignored anywhere and denied by the dev server, a second line of defence if `FLOW_TOWER_HOME` points inside the repo; user-folder checks resolve paths with the native realpath, so case variants on macOS are caught.
- The user's own data lives outside the repo, in `~/.config/flow-tower` (or `FLOW_TOWER_HOME`): the key file, the voice journal and the voice memory, created readable by the owner only. `OPENROUTER_API_KEY` is read from the environment, then the user folder, then the git-ignored `.env` in the flow-tower folder (a fallback). Nothing personal is written in the repo.
- `/api/file` never serves the user folder, even when a tower root contains it.
- GETs under `/api/voice` refuse cross-site requests: the journal stats and the voice memory are personal.
- The tower loader no longer reads secret files (key and credential files, `.ssh`, `.git`…) or the user folder: a prompt `file:`, agent `from:` or nested tower pointing at one gets the error "is a secret file or in the user folder (~/.config/flow-tower): not read". One guard, `src/core/secrets.ts`, shared with `/api/file`.
- Symlinks cannot leak the user folder through the loader: a tower file is checked by its real path before it is read (a repository could ship `x.tower.yaml` linked to the voice journal, and YAML errors quote the lines they fail on), folder scans skip links that leave the scanned folder or enter the user folder, a referenced file that is secret or in the user folder is refused without checking whether it exists, and the startup warning about `FLOW_TOWER_HOME` inside the flow-tower folder follows symlinks.
- Accepted voice notes are capped at 20 and 2000 characters (409 past the cap) and reach the agent as preferences that never override its instructions, the tool results or the screen. The default user folder is 0700 (a `FLOW_TOWER_HOME` folder that already exists keeps its permissions; the files are 0600 either way), whole-file writes are atomic and leave no temp file behind, journal times are clamped, and the server warns at startup when `FLOW_TOWER_HOME` is inside the flow-tower folder.

## [0.4.0] - 2026-10-10

### Added
- Voice agent (#63): ask about the tower on screen ("cosa c'è nel secondo livello?", "what is the triage connected to?", "open the first file") and it answers out loud in your language, focusing, selecting, highlighting and opening what it talks about. An LLM (default `google/gemini-3.1-flash-lite`) with twelve tools that read and act on the tower in the page; replies spoken by OpenRouter text-to-speech (default `elevenlabs/eleven-flash-v2.5`, one multilingual voice); barge-in; echo filter. Plain commands stay instant with the local parser. Settings → Voice → Spoken replies.
- Voice language in Settings (Auto, Italiano, English), sent to transcription as a hint; command words forgive one misheard letter and more Italian verbs are understood (aprimi, portami, vediamo, andiamo…).
- Node list: with a layer focused and no node selected, a panel on the right lists the layer's nodes in flow order (type tag, name, sub-tower, live state). The names stay readable however small or far the cards are; a click selects the node and the inspector takes its place.
- Voice commands (#62): press V or the MIC button (top bar, library header) and speak, in Italian or English, to open a project, focus a layer by number or name, select a node or agent, switch to map or tower view, go to the overview, go back, open the library or turn the microphone off. Clips end after ~0.6 s of silence and are transcribed by OpenRouter (`openai/whisper-large-v3-turbo`, override with `FLOW_TOWER_VOICE_MODEL`); commands are matched locally against the names on screen, tolerate misheard words, and offer a numbered choice when a name is ambiguous. A caption under the top bar shows what was heard and done. Listening stops after 2 minutes without a command. Needs `OPENROUTER_API_KEY`; not available in the static demo.
- `voice-commands` example: the tower of the voice widget itself, with the speech engines it weighed (Web Speech on-device and cloud, Whisper in the browser, OpenRouter) and a planned LLM intent step.
- `db-api-playbook` example: how to build and run an HTTP API over a database (approach, contract, data access, security, shipping, operations), with a request-pipeline sub-tower and notes pages citing current standards (OWASP API Top 10 2023, OpenAPI 3.2, RFC 9457, RFC 9700, RFC 9745), checked on 2026-10-10.
- `validate` warns about node labels the card cuts (over 18 characters, 13 on a node with a nested tower) (#56).
- Deep links: `?tower=…&layer=…&node=…` opens a tower (nested ones too), focuses a layer or selects a node (#7).
- `--browser <app>` opens the page in another browser; `$BROWSER` works too (#56).
- `approval.description`, like the other operation fields; shown in the node panel.
- Skill and docs: a "Verify against the code" step after validate (prove each edge, list every exit, trace a run per entry point, fresh-context reviewers for big systems); read rule docs, agent bodies and hook code in full; classify hooks from their code; record source conflicts; towers in the mapped system's language; a "Services without agents" guide for HTTP APIs and workers; guidance from two evaluation runs (dev-squad without its tower, langchain-ai/open_deep_research): LangGraph `Command` routing and subgraphs, attempts vs retries, orchestrator hubs, pipeline failures, hook wiring, a reviewer prompt (#56, #7).

### Changed
- `validate` errors point at the fix: a value that fits no form of a field names the missing part (`fanout.max: required field missing`, not `Invalid input`), and YAML errors from an unquoted `: ` or comma say to quote the value (#56). Schema errors name layers and nodes by id (`review.gate.approval`), not by index (`layers.6.nodes.3.approval`).
- Examples: 78 node labels that the card cut are shorter; exact identifiers moved to the description.

### Fixed
- Two flow-tower servers started from the same checkout (a second `--port`, or the e2e server next to a dev server) no longer break each other: each port has its own Vite dependency cache. Before, an open page could fail with "error loading dynamically imported module".
- `dev-squad` example: the sample code now does what its tower shows, and the tower shows what the code does (found by the #7 evaluation run). The lead can request plan approval and the pipeline polls and resumes it; `open_pr`, `run_tests` and `request_approval` run in the issue worktree, not the process directory; any throw or the $15 issue budget comments on the issue and logs the run (new "Run stopped" output); a red suite or an unmet criterion holds the verifier; a review round passes on blocking findings only; the `squad:skip` opt-out wins over the policy upgrade; the reviewer's bash guard and the area rules reach `runAgent` sessions; headless runs deny `ask` permissions explicitly; quick fixes get a CHANGELOG entry and PR body; bad webhook JSON gets a 400; the unused Redis queue and the serverless receiver are gone (the receiver runs in the container); sample logs match the code.

### Security
- Voice commands (#62): `OPENROUTER_API_KEY` stays on the local server (read from the environment or from the `.env` file in the flow-tower folder, which is git-ignored) and never reaches the page; `GET /api/voice` only says whether a key is set. Transcription requests ask OpenRouter for zero data retention (`provider.zdr`; `FLOW_TOWER_VOICE_ZDR=0` turns it off). `/api/voice` only answers this app's page: an exact `application/json` content type, no cross-site `Origin` / `Sec-Fetch-Site`, and the page's own `x-flow-tower-voice` header; the body is capped at 2 MB and at most 2 transcriptions run at once.
- `/api/events` and the OTLP endpoints check the content type by its exact essence and refuse cross-site browser requests. Before, `text/plain;x=application/json` passed the substring check while browsers send it without a CORS preflight (found by the dev-squad security review of #62).
- `/api/file`, `/api/workspace` and the events buffer refuse cross-site browser reads. Vite's default CORS lets pages on other localhost ports read them.
- `/api/file` never serves secret files (`.env*`, `.envrc`, `.git-credentials`, private keys, `.npmrc`, `.netrc`, `*.tfvars`; anything under `.git`, `.ssh`, `.aws`, `.gnupg`, `.docker`, `.kube`), even inside a tower root. Dogfood towers with `root: ../..` have the flow-tower folder as their root, where the local key file lives.

## [0.3.0] - 2026-10-10

### Added
- Study-notes examples: `physics-notes` (mechanics) and `history-notes` (the French Revolution), small towers that are not agent systems.
- Math in Markdown files: `$$…$$` is rendered by KaTeX in the file viewer (single dollars stay text, for prices).
- Live events: `?tower=` on `/api/events` (and `emit --tower` with `--source` too) restricts matching to one tower, for two versions of the same project in one library (#52).
- Docs: a second server with `--port`, and where live events go (#52).

### Fixed
- Edge labels no longer sit under the nodes before and after them: the layout reserves room for each label and places it next to its edge, in the 3D scene and in the SVG / PNG export (where long labels are no longer cut).

### Security
- KaTeX stays on 0.16: `npm audit` reports a low-severity advisory (GHSA-238p-pmpm-9mq7) that needs an existing prototype pollution and the `trust` option, which the viewer does not set. The fix is the 0.19 major.

## [0.2.0] - 2026-10-10

### Security
- The repository is public with `main` protected by a ruleset: pull requests only (no direct or force pushes, no deletion), passing CI, maintainer review through CODEOWNERS. Secret scanning with push protection and Dependabot alerts are on; workflows get a read-only token, and PRs from forks need approval before their workflows run.
- Commit history rewritten to the GitHub noreply address before going public.

### Added
- Zoom to selection: selecting a node (click, arrows, lists, search) centers it in the free area and moves the camera in close enough to read it and its neighbours, following as you move between nodes, in tower and map view. A closer zoom of your own is kept.
- Docs: **[what goes where](docs/what-goes-where.md)**, what belongs in a layer, a node, an edge (and a cross-layer link) and a nested tower, with do / don't rules and a validated example; a compact version in the skill's `reference.md`, linked from the procedure, the schema reference and the README.
- File viewer: **Wrap** (W) wraps long lines with a hanging indent under the code; Markdown files open **formatted** (V switches to source) with GitHub tables, YAML frontmatter as a small metadata table, links to the node's other files opening in the viewer and external links in a new tab. Rendering is inert: raw HTML is dropped, unsafe URLs removed and remote images never loaded. Both choices are remembered.
- Schema (#31), the gaps the presets hit, all optional and backward compatible:
  - run-wide `budget` / `limits` at the top level (shown in the Layers panel);
  - `budget` as a list, with `amount` + `currency`, `per` (run, item, month...), `for` (model, media...) and unit `rate`;
  - quotas in `limits.rate` (`100/24h`, `300/5m`) and `limits.description`;
  - `trigger.timezone` and `hours`;
  - `approval.when` (conditions such as `refund > 500 EUR`), `per` (per-item), `rounds`, `escalate_to`, `relayed_by`, `via` as a list, and the `dismiss` and `takeover` actions;
  - `fanout.by` as several dimensions, plus `from` and `pick` for supervisor queues;
  - `data`: `biometric` sensitivity, `retention: none`, `retention_after`, `lawful_basis` (GDPR), `disclosure` (C2PA, AI labels);
  - evals with `unit` and `illustrative`;
  - `rollout`: `staged` with `steps`, `metric`, `guard`, `arms`, `sample`;
  - `sla` relative to an event, before one, by a date, in business days, or as an external wait;
  - `async` (poll / callback), `exactly_once`, and typed `decision` outputs (binary / choice / score / ranking, threshold, confidence, pinned model, fail open / closed);
  - agent `skills` and `disabled_tools`;
  - edges with `async`, `group` (alternatives), `version`, the A2A `card`, and the `email` / `manual` protocols;
  - durations in years (`10y`).

  The node panel, markers (`BIO`, `1×`, `POLL`, currency budgets) and edge labels show them; JSON Schema, docs and the skill reference are updated, and the presets use them instead of the old workarounds.
- Tokens and cost per node (#9): Flow Tower accepts OpenTelemetry logs (OTLP/HTTP JSON on `/v1/logs`; `/v1/metrics` and `/v1/traces` are acknowledged). Claude Code's `claude_code.api_request` and Codex's `codex.sse_event` / `codex.turn_cost` become `usage` events on the matching agent node; totals show in the node panel, the live feed header (tower and sub-towers) and the library cards, counted once per project. Ready-made `integrations/claude-code/telemetry.json` and a Codex `[otel]` block; the simulator and the online demo send sample telemetry.
- Export (#15): **P** (or the PNG button) and **X** (or SVG) download a ZIP with every layer of the project as its own image, plus the map of all its layers (laid out like the map view), for the project tower and each sub-tower in nested folders. SVGs are plain and editable, in the active theme's colors (nodes with type, model and runtime tags; edges with kinds, arrows and labels). PNGs are the same drawings at Full HD (fit to 1920×1080, UI fonts embedded); the PNG pack also holds the 3D view as on screen, post-processing included. The buttons show progress. Works in the online demo too.
- Update notice (#35): once a day the local server asks GitHub for the latest release (cached 24 h, 1.5 s timeout, silent on failure). A newer version prints the update command in the terminal and shows a `↑ vX.Y.Z` link to the release notes in the top bar (`/api/version`). Off with `--no-update-check`, `FLOW_TOWER_NO_UPDATE_CHECK=1`, in CI, in the E2E suite and in the static demo; documented in the README (*Privacy and updates*).
- Live demo on GitHub Pages (https://jamesmoriartydecripto.github.io/flow-tower/): `npm run build:demo` freezes the example library and every referenced file into a static site (same sandbox rules as `/api/file`, no local paths), and an in-browser simulator plays live events on the tower on screen (DEMO chip to pause). Deployed by `.github/workflows/pages.yml` with pinned actions.
- Pull request template.

### Fixed
- Node panel connections: long names or labels no longer collapse into a one-letter-wide column (text that looked vertical); they wrap by words next to the kind, and the protocol and layer tags stay whole.
- Claude Code live events (#44, verified with a real `claude -p` session with background and foreground subagents):
  - turns Claude Code injects (subagent reports, task notifications, system reminders, cross-session messages) are logs, not user prompts;
  - background subagents stay lit until `SubagentStop` instead of ending when they are launched;
  - every subagent event carries the `role` (the `description` of the `Agent` call), so several subagents of the same type map to different nodes;
  - `SendMessage` to a finished subagent starts it again;
  - the main session is always `agent: main`, and an empty `agent_type` no longer produces `agent: ""`;
  - a foreground subagent ends once and reports its tokens and duration as a `usage` event.
- `match:` rules support negation: `!field:pattern`.
- Live feed: when the initial load of recent events finished after a newer pushed event, older events were added again (duplicate rows, React key warnings); the initial load now only fills in ids not applied yet, and keeps the feed in order.
- Half-screen windows: the export buttons made the bottom bar run over the legend; below 760 px the layer-spacing slider moves out of the bar (it is still in Settings).

## [0.1.0] - 2026-10-09

First release.

### Added
- Release Auditor preset (`examples/release-auditor`): the pre-release bug sweep of this repository as a tower, with charters, threat model, severity and false-positive rules, finder and verifier prompts, `gates.sh` (tsc, vitest, examples, semgrep, npm audit, gitleaks over the whole history) reporting live to the tower, and an E2E Sweep sub-tower. The v0.1.0 audit report is in `reports/v0.1.0.md`.
- Playwright E2E suite (`npm run e2e`, `e2e/`): one test per example tower driven from the keyboard (layers, node panel, connections, map view, every sub-tower in and out), referenced files served, path traversal refused, live feed, malformed and oversized event bodies, panels at seven screen and interface sizes, axe (WCAG 2 A/AA) on library, HUD and Settings. Fails on any console or page error.
- Every YAML and JSON file under `examples/` must parse (`tests/examples.test.ts`).
- Sales Pipeline (prospect → closed deal → invoice) and Invoicing with Fatture in Cloud (SDI e-invoicing, collections, passive cycle) presets, researched online with sources.
- README demo GIF (and full MP4) plus new screenshots: tower, map, node panel, library.
- Social Media Studio preset (per-platform API quotas, approval gates, comment/DM triage, publisher sub-tower).
- AI Video Studio, Ebook Studio, Mobile App Studio and Marketing Studio presets, each researched online with sources in its README.
- Docs for context engineering: `docs/architecture.md` (which file owns what, read on demand), `examples/README.md` (examples indexed by pattern), load-on-demand maps in CLAUDE.md and AGENTS.md; the skill and the generation guide cover operational fields.
- Ten researched presets for different professions and shapes: SRE incident responder, fraud review desk, deep research team, AI co-scientist, airline customer service, ambient chief of staff, legacy-portal browser worker, A2A purchasing concierge, legal due diligence, website & web design studio (frontend and backend sub-towers), plus a Jev decision-layer harness. Each has real files, sources in its README and uses the operational fields.
- Schema: operational fields on agents and nodes (inherited by nodes): `trigger`, `approval`, `budget`, `limits`, `fanout`, `data`, `evals`, `version`, `rollout`, `sla`, `credentials`, `sandbox`; edge `protocol` (mcp, a2a, http, grpc, webhook, queue, event, stdio); `recording` resource kind. Shown as node markers (×N, PII, WEBHOOK, ≤15m, $2), ghost outlines for fan-out, protocol on edge labels, and Operations / Data / Evals sections in the node panel. Search matches triggers, sensitivity, region and version.
- Settings → Text: interface size (80–160%, scales panels and text together, capped automatically so panels still fit the window), text font (HUD / system) and title font (Orbitron / same as text).
- Starter examples (1–3 layers, short YAML): single agent, RAG bot, PR review bot, personal voice assistant.
- Node panel: connections split into "Across layers" (with the target layer) and "In this layer"; click or Enter jumps there and moves the camera, hover highlights the target, "Back to …" (B) undoes a jump, C / Shift+C cycle connected nodes.
- Keyboard inside panels: Enter / I enters the node panel, ↑ ↓ Home End walk sections and buttons, ← → switch tabs (or move along a row), Esc returns to the scene; the file viewer takes and gives back the focus.
- Sub-towers by keyboard: S / Shift+S select the next / previous sub-tower node, Enter dives in, Backspace returns onto the node you entered from, Shift+Backspace to the project root.
- Full keyboard control: arrows move spatially between nodes and across layers, PgUp/PgDn layers, Shift/Alt+arrows and +/− for the camera, [ ] inspector tabs, F live feed, O auto-orbit, ? shortcuts overlay, visible focus ring, Settings focused on open.
- Library: sort by recent / name / size / live, keyboard navigation (arrows, Enter), Tower / Map buttons per card, tags, runtime mix, last-modified time, live project count, "open" badge on the current project.
- Settings → Animations: style (dots, comets, pulses), size, speed and density for flows between nodes and between layers; Visible by default: edge labels, node subtitles, links, grid, frame, base, scanner, sparkles.
- Sub-towers are easy to find: bigger stacked-plates badge, `⇣ SUB` in node subtitles, a Sub-towers list in the Layers panel (select / enter), a SUB-TOWER chip in the inspector and a legend key.
- Layer transparency slider in Settings (the focused layer always stays nearly opaque).
- A description on every button, shown in a HUD-styled tooltip.
- Settings page (⚙ or `,`): themes (Mark, Arc reactor, Stealth, Ember, Verdant, each with a matching live palette), quality, ambient animations, particles, glow strength, default view (auto = map above 10 layers), layer spacing, auto-orbit, spotlight, follow, live chips, controls hint; saved per browser.
- Map view: layers laid out side by side and seen from above (Tower / Map switch, `M`, `?view=map`).
- `flow-tower emit` streams JSONL from stdin live (batches every 250 ms), so `codex exec --json` and `pi --mode json` show up in real time.
- Harness-neutral tower generation: `docs/generate-a-tower.md` procedure, root `AGENTS.md`, `flow-tower guide`, and `install-skill --target claude|codex|pi|hermes|cursor|agents [--project]` (Agent Skills folders, ships `procedure.md`).
- Live events from OpenAI Codex: `codex` adapter for hooks, `codex exec --json` streams and the legacy `notify` payload; `integrations/codex/`.
- On-demand rendering with an FPS budget: `eco` (20 fps cap, no post-processing, 0 renders when idle), `balanced` (30 fps), `high` (60 fps); 10 fps and no decorative motion while the window is unfocused.
- Live palette (cyan running, green done, red error), live chips above active nodes, per-layer live badges, library live dots, sub-tower activity on parent nodes.
- Live feed: Starts/Errors filters, Tower/Library scope, Spotlight, Follow (camera follows activity), Pause, jump to nodes in any tower.
- Pan with Shift + left drag and with Shift + two-finger trackpad scroll (pinch still zooms).
- Claude Code skill (`skills/flow-tower`) that inventories an agentic codebase and writes a validated tower; `flow-tower install-skill [--project]`.
- `flow-tower validate <files|dirs> [--json]` (exit 1 on errors), usable in CI.
- Realtime: `POST /api/events` ingest with adapters for Claude Code hooks, Claude Agent SDK, Pi and Hermes Agent; node matching by agent/tool names or `match:` rules; live node beams/halos, error flashes, Live feed panel, per-node live info in the inspector.
- `flow-tower emit` command (stdin payloads from hooks, or flags for scripts) and `integrations/` configs.
- `npm run simulate` replays a plausible multi-walker run against any tower.
- Layer lens: hovering a layer (or its entry in the Layers panel) magnifies it and its neighbours, spreads the stack around it and dims the rest; clicking an empty plate focuses the layer. Cross-layer links follow the animation.
- 3D tower renderer (three.js / react-three-fiber): stacked glass layers, left-to-right flowcharts laid out with ELK, animated flow particles, bloom, scanner and arc-reactor base.
- YAML tower format (`*.tower.yaml`) validated with zod, plus generated JSON Schema for editor autocomplete.
- Registries for `prompts` and `agents`; `from:` import of Claude Code agent files (`.claude/agents/*.md`).
- Nested towers (`tower:`) with drill-down navigation and breadcrumb.
- Typed edges (`flow`, `call`, `spawn`, `handoff`, `return`, `data`) with shorthand syntax `a -> b [kind]: label`; cross-layer `links`.
- Inspector (overview, harness, connections, system prompt with `{{vars}}`, tools, files) and syntax-highlighted file viewer.
- Search, node-type filters, upstream/downstream path highlighting, layer focus, explode control, keyboard shortcuts.
- Validation panel (errors, warnings, info) and live reload on any referenced file change.
- `flow-tower` CLI with `init` starter template; read-only file API sandboxed to the tower root.
- `examples/dev-squad`: multi-agent software delivery system on the Claude Agent SDK with two nested towers.
- `examples/game-studio`: AI game development studio (14 layers, 141 nodes, 8 nested towers, depth 2).
- `runtimes` registry, per-node `runtime`, `resources` (logs, scripts, dashboards, endpoints) and `status` (planned / experimental / deprecated).
- Library mode: CLI accepts directories and multiple entries; project gallery with tags, stats and health.
- Batched renderer (instancing, batched lines, troika BatchedText), distance-based text LOD, quality presets.
- Large log files are previewed by their tail.
- `scripts/gen-stress.ts` synthetic tower generator for performance testing.
- `examples/course-studio`: course creation studio (12 layers, 109 nodes, 5 nested towers) with researched references.
- Search results ranked by relevance (label > id > model/tools/runtime > description).

### Security
- Release audit (see `examples/release-auditor/reports/v0.1.0.md`): semgrep (javascript, typescript, react, nodejs, secrets) clean after one false positive, npm audit 0 vulnerabilities, gitleaks over the whole git history: no leaks.
- semgrep (javascript, typescript, react, nodejs, python, secrets rulesets): no findings; two loopback `http://127.0.0.1` fetches in `integrations/` annotated as intentional.
- Tower files can only read inside their project (the git repository that contains them, or the opened folder): prompt `file:`, agent `from:`, nested `tower:`, `files`, resources and symlinks pointing outside are refused with an error, and `root:` cannot leave the project. Before, a tower from a cloned repository could pull any local file (e.g. `~/.ssh`) into the workspace and the node panel, and `root: /` widened the `/api/file` sandbox to the whole disk.
- The Claude Code SessionStart hook runs `flow-tower emit` instead of `npx flow-tower emit`: the package name is not published, so npx would have fetched whatever package claims it. Docs and example READMEs no longer suggest `npx flow-tower`.
- `POST /api/events` refuses batches over 1000 events (413): each event is matched against every node, and a huge batch stalled the dev server.

### Changed
- Library cards are plain containers with one primary button (the title), so the Tower / Map buttons are no longer nested inside a button; descriptions are focusable and scroll with ↑ ↓.
- Dialogs (Settings, Shortcuts, file viewer) are modal for the keyboard: focus moves in on open, Tab stays inside, and focus returns to where it was on close. Shortcuts scrolls with ↑ ↓ PageDown on short screens.
- Legend entries are focusable. Tooltips also appear on keyboard focus; the stripped `title` stays available to screen readers. Settings sliders and switches are named after their row. Layers panel entries preview their layer on focus as on hover. Live feed messages show their full text on hover.
- File viewer: ← → switch files and ↑ ↓ PageUp PageDown Home End scroll the code from anywhere in the viewer.
- `prefers-reduced-motion` turns off HUD animations; the smallest labels never render below ~7 px at the 0.7× interface floor.
- README trimmed: examples summarized with a link to the full index; NEXT.md and CONTRIBUTING.md refreshed.
- Glow only where it matters: static structure stays below the bloom threshold; selection, hover, focused layer and live activity glow. Cheaper bloom.
- Focused layer gets a near-opaque plate and the other layers dim further, so the focused flow reads cleanly.

### Fixed
- Found by the release audit (each with a regression test in `tests/` or `e2e/`):
  - Two towers that reference each other no longer vanish from the library (the app showed "no tower files found").
  - A number in agent frontmatter (`name: 2025`) no longer breaks every live event POST and the search.
  - Backspace out of a sub-tower shared by several nodes lands on the node you entered from, not the first one.
  - The runtime spotlight of a sub-tower no longer dims the whole parent tower after going back up.
  - A live reload that removes the selected node or the focused layer clears the selection instead of dimming everything.
  - Clicking the current tower in the breadcrumb keeps the selection.
  - Arrows still move when the selected node's type is hidden in the legend.
  - Shift+C without a previous jump goes to the last connection, not the second to last.
  - The B / "Back to …" trail is per tower (node keys repeat across towers).
  - Esc with the pointer on a connection row no longer leaves its hover highlight stuck.
  - `/` no longer focuses the top-bar search behind Settings, Shortcuts, the file viewer or the library.
  - Live events land on towers whose path contains `#`.
  - Live feed and inspector no longer overlap in half-screen windows; the Issues panel stays above the live feed.
  - Focus rings of full-width rows (feed, files, connections) are no longer clipped.
  - Six example data files were invalid YAML (unquoted `[slug]`, `: ` inside plain scalars, flow sequences as keys); two missing figures of the ebook sample were added; Markdown tables and links fixed across the docs.
- Performance, found by the release audit:
  - Hovering or selecting a node no longer rebuilds every line batch and relinks the line shader (game-studio, 11 hovers: shader links 48 → 4, buffer uploads 6,488 → ~320).
  - Live events are matched with compiled patterns (41 ms → 1.4 ms per event on the 1,769-node examples library).
  - Events that land on no node no longer keep the visible tower rendering for 1.7 s each.
  - The file watcher no longer adds a listener per path on every reload.
  - Layer grid geometries are disposed on tower switch and theme change (GPU memory grew with each switch).
  - The library re-renders only the card whose live state changed.
  - Idle costs nothing: live polling, the closed live feed and the tooltip watchdog no longer wake up while nothing is live or shown.
  - A live reload keeps unchanged towers as they are, so the tower on screen is not laid out again when another file changes.
- Creating a file that a tower references (and was missing) now reloads the library, so its warning disappears without touching the YAML.
- Library tag bar shows the 12 most used tags with counts and a toggle for the rest (100+ tags filled the screen).
- HUD corner brackets no longer scroll with the content of scrolling panels (legend, layers, issues, shortcuts).
- Camera framing respects the HUD (#30): the projection is centered on the free area between panels (setViewOffset), framings fit that area, opening the inspector or the live feed slides the scene instead of covering it, and a node selected under a panel is brought into view with the smallest camera move. When panels open or close, the camera zooms out only as much as needed for the visible nodes to fit, and returns to the previous distance when they fit again.
- vitest only runs `tests/`: sample `*.spec.ts` files inside examples are content, not project tests.
- Library: project descriptions are no longer cut; up to 4 lines, longer ones scroll inside the card.
- Schema docs: labeled edge shorthand (`a -> b: label`) must be quoted in YAML.
- Node titles and subtitles no longer spill out of the node: width-aware truncation (whole subtitle parts) plus a clip at the node border.
- Crash when returning to a parent tower with a layer focused (stale scene used the new focus index).
- Library arrows now work wherever the focus is (and wrap left/right); T / M open the focused card as tower / map.
- Choosing Tower or Map now sticks: sub-towers and other projects open in the same view (saved as the default view).
- HUD audit (1440×900 and 1280×720): controls hint no longer overlaps the legend, legend tabs no longer wrap, narrower feed/inspector on small screens, tooltips no longer linger after their panel closes, canvas redraws after a window resize.
- Plates now occlude the layers below in proportion to their opacity (stack-aware draw order).
- Esc did nothing in the library (focus in the filter) and with a slider focused; pressing L typed an "l" into the library filter.
- Live mode update loop (useSyncExternalStore tearing on an in-place-mutated store) and a dashed line that recompiled its shader on every render.
- Inspector and HUD text overlaps: chips under the close button, long table keys, validation panel over the inspector, layer list over the legend.

[Unreleased]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.26.0...HEAD
[0.26.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.25.0...v0.26.0
[0.25.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.24.0...v0.25.0
[0.24.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.23.0...v0.24.0
[0.23.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.22.0...v0.23.0
[0.22.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.21.0...v0.22.0
[0.21.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.20.0...v0.21.0
[0.20.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.19.0...v0.20.0
[0.19.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.18.0...v0.19.0
[0.18.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.17.0...v0.18.0
[0.17.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.16.1...v0.17.0
[0.16.1]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.16.0...v0.16.1
[0.16.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.15.0...v0.16.0
[0.15.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.14.0...v0.15.0
[0.14.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.12.0...v0.13.0
[0.12.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/JamesMoriartyDecripto/flow-tower/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/JamesMoriartyDecripto/flow-tower/releases/tag/v0.1.0
