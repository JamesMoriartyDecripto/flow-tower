# 503-01: check-example flags a file that calls the example by its path in this repo

Rules: English only; edit only Files; comments say why; no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Append new cases to tests/check-example.test.ts; never rewrite or empty an existing test. Verify: run tests/check-example.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: `flow-tower copy <example>` puts an example in `./<example>`. A prompt or script that calls its own files as `examples/<example>/...` works in the flow-tower checkout and fails in the copy. examples/devops-studio passed `check-example` with 25 such commands in its prompts (#503): the check reads the tower's paths, not the text of the other files.

1. In src/cli/check-example.ts, in the loop that walks every file (the comment `// Checks 4 and 5: walk every file once, ...`), for each text file other than the top-level `README.md` (its run instructions document the repo checkout, which is legitimate), add a finding with rule `repo-path` for every line that contains `examples/<name>/`, where `<name>` is the checked folder's base name (`basename(dir)`). `file` is the relative path, `line` the 1-based line, `text` the trimmed line cut to 200 characters like the other findings. Only with the trailing slash: `examples/<name>` alone (a sentence naming the folder) is fine. Add a one-line comment saying why (the path breaks once the example is copied). Update the file's header comment (lines 2-4) to list this check.
2. docs/architecture-cli.md line 16 describes check-example's checks: add "no file but README.md calling the example by its path in this repo".
3. Append cases to tests/check-example.test.ts, using the file's `make` and `check` helpers:
   - a folder whose `prompts/main.md` contains `run node examples/<its folder name>/scripts/x.mjs` fails with exit 1 and a `repo-path` finding on `prompts/main.md` line 1 (`--json`);
   - the same text in `README.md` only (keep its Sources heading) passes;
   - `examples/<its folder name>` without a trailing slash in `prompts/main.md` passes;
   - `examples/other-example/scripts/x.mjs` (another folder's name) in `prompts/main.md` passes.
4. Run `node bin/flow-tower.js check-example examples/devops-studio` and report its result in Known gaps (it should pass after #503's prompt changes).

Files: src/cli/check-example.ts, docs/architecture-cli.md, tests/check-example.test.ts
