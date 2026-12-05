# 480-34: DOP14 from tier 2 keeps the deploy tag, the summary leaves later checks out

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the PR review found two results that disagree with the checklist:
- DOP14's row says "a tag per deploy and the running revision reported; from tier 2, for `image`/`package`, an SBOM and a signature or provenance", and its facts row says "also". From tier 2 with an `image` or `package` artifact the predicate checks only the SBOM and the signature, so a repo with both and no deploy tag or no reported revision passes.
- A check whose tier is above the project's tier gets `level: 'later'`, but `summary.pass`, `fail` and `open` still count it, so a tier-0 project's summary shows tier-3 failures as its own.

Read examples/devops-studio/scripts/checks-rules.mjs (DOP14), checks.mjs (the level and the summary), checks.d.mts, and tests/devops-studio-checks.test.ts ("DOP14 and DOP32 ask less below tier 2", "the summary counts checks as checksNotRun").

1. DOP14 from tier 2 with an `image` or `package` artifact: the deploy tag and the reported revision are required as below tier 2, and the SBOM and the signature as today. A fail note lists every part that is missing, joined with " and " (`no deploy tag or no reported revision`, `no SBOM or signature/provenance step`). A pass keeps the revision's evidence.
2. checks.mjs summary: `pass`, `fail`, `open`, `na`, `unavailable` and `checksNotRun` count only checks whose level is not `later`; a new key `later` counts the checks with level `later`. Add `later: number` to the summary type in checks.d.mts.

Tests (append):
- DOP14 at tier 2 with `artifact: 'image'`, an SBOM run and a sign run in CI, and `deploy.tags: false` fails with a note containing "no deploy tag"; with tags and a revision too it passes.
- score() on a context with `tier: 0` and a checklist row of tier 3 whose predicate fails: `summary.fail` does not count it and `summary.later` is 1.

Files: examples/devops-studio/scripts/checks-rules.mjs, examples/devops-studio/scripts/checks.mjs, examples/devops-studio/scripts/checks.d.mts, tests/devops-studio-checks.test.ts
