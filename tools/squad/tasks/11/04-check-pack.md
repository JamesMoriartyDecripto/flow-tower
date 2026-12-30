# 11 04: a check that the package works

Rules: English only; edit only the files named below; plain JavaScript in scripts/check-pack.js (Node 22, no dependency but `@playwright/test` of this repository); no new comment.
Read package.json, .github/workflows/ci.yml, bin/ts-script.js, playwright.config.ts, tools/squad/README.md (what `squad init` needs).
Verify: `run typecheck`, `run test tests/check-pack.test.ts`; `finish` with the output and a `Known gaps:` line. The whole script is run after you: it needs the network.
Skills: tests

Why (#11): the package that npm serves is not what the other tests run.

1. scripts/check-pack.js, run as `npm run check:pack`:
   - `npm pack --json` into a temporary folder. From its list of files: `shipProblems(files, tracked)`, a pure exported function, gives one line for each file that must not ship: any file git does not track except those under `lib/`; anything under `tests/`, `e2e/`, `tools/squad/tasks/`, `.github/`, `.claude/`; a name that starts with `.env`; a `*.log` outside `examples/`. It also gives a line for each path that must be there and is not: `lib/cli/validate.js`, `bin/flow-tower.js`, `skills/flow-tower/SKILL.md`, `docs/generate-a-tower.md`, `examples/dev-squad/dev-squad.tower.yaml`, `tools/squad/run.mjs`, `index.html`, `vite.config.ts`.
   - Install the tarball in an empty folder with a space in its name. Every command runs with HOME, USERPROFILE, XDG_CACHE_HOME and FLOW_TOWER_HOME in that temporary folder, and with FLOW_TOWER_NO_UPDATE_CHECK=1, so the machine's own files are never touched.
   - Run the installed command (`node_modules/.bin/flow-tower`, with `shell: true` only on Windows) and check the exit code and a piece of the output: `--version` equals package.json; `init a.tower.yaml` then `validate a.tower.yaml` with 0 errors; `validate dev-squad` by name; `copy --list`; `guide`; `install-skill` (into the temporary home); `squad init` in a new git repository there; `emit --kind custom --url http://127.0.0.1:1` ends with 0.
   - Start the server on a free port with `a.tower.yaml` and `--no-open`, open it with Playwright (`channel: 'chrome'`), wait for the `canvas`, and fail on a page error, a failed request or an answer of 400 or more. Send one event with `emit --url` and see it in `/api/events` or where the app reads it. Stop the server by its own process.
   - One line for each check, `ok` or `FAIL` with the last lines of the output; exit 1 when any failed; the temporary folder is removed either way.
2. .github/workflows/ci.yml: a job `package` on ubuntu-latest, 10 minutes at most, Node 22 with the npm cache: checkout, `npm ci`, `npm run check:pack`.
3. tests/check-pack.test.ts: `shipProblems` with a good list, an untracked file, a task file, a log and a missing path. Importing the script must not run it.

Files: scripts/check-pack.js+, package.json, .github/workflows/ci.yml, tests/check-pack.test.ts+
