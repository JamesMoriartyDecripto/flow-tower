# 480-39: untrusted checkouts by gh pr checkout, image users that manifests do not prove

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476, #480): the PR review of #479 found two checks that conclude more than the facts show:
- In a `pull_request_target` or `workflow_run` workflow, `gh pr checkout ${{ github.event.pull_request.number }}` checks out the fork's head and runs its code with the repository's secrets. detect-ci.mjs `untrustedCheckout` flags a run only when the same line also names a head ref, and it reads only the `run:` line, not the lines of a `run: |` block, so this common pattern is missed.
- DOP11 passes every image without a `USER` as soon as any manifest in the repo has `runAsNonRoot` (`pod` facts), with no link between that manifest and the image. It must stay open for the expert, as the "inherits USER" case does.

Read examples/devops-studio/scripts/detect-ci.mjs (`untrustedCheckout`), examples/devops-studio/scripts/checks-rules-runtime.mjs (DOP11: `pod`, `podNoted`, `inherited`), tests/devops-studio-ci.test.ts ("flags a privileged trigger", "review fixes for gates"), tests/devops-studio-runtime.test.ts ("takes the user from manifests").

1. untrustedCheckout: under a privileged trigger, any line (a `run:` line or a line of its block) containing `gh pr checkout` is an untrusted checkout; a line containing `git checkout` or `git fetch` is one when it also matches the existing HEAD pattern. The `actions/checkout` `ref:`/`repository:` branch is unchanged (the actions/cache case in the existing test stays null).
2. DOP11: when an image without USER is covered only by a manifest's pod security, keep the note `image has no USER; manifests enforce non-root` and set `inherited = true`, so the result is `open` (the expert confirms the manifest runs that image). Change the "takes the user from manifests" test only to add that its status is `open`.

Tests (append):
- ci: `on: pull_request_target\njobs:\n  a:\n    steps:\n      - run: |\n          gh pr checkout ${{ github.event.pull_request.number }}\n          npm test\n` has `untrustedCheckout` `{ line: 6 }`; the same with `on: pull_request` is null.
- runtime: the existing manifest case is `open`.

Files: examples/devops-studio/scripts/detect-ci.mjs, examples/devops-studio/scripts/checks-rules-runtime.mjs, tests/devops-studio-ci.test.ts, tests/devops-studio-runtime.test.ts
