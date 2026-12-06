# 499-06: review fixes for repos.mjs and plan.mjs

Rules: English only; edit only Files; plain functions, comments say why; JavaScript ESM in the scripts, TypeScript under vitest in the tests, no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Append new cases to the test files; never rewrite or empty an existing test. Verify: run tests/devops-studio-repos.test.ts, tests/devops-studio-plan.test.ts and tests/devops-studio-quotes.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: the review of steps 04 and 05 found four real problems.

1. `gh(path)` is copied verbatim in examples/devops-studio/scripts/plan.mjs:24-28 and examples/devops-studio/scripts/repos.mjs:45-49 (same body, same comment "--paginate concatenates the JSON arrays of the pages: `][` joins them."). Export it once from repos.mjs (add it to repos.d.mts: `export function gh(path: string): unknown;`) and import it in plan.mjs; delete the copy in plan.mjs.
2. A repo name joins the run folder unchecked: repos.mjs:21 `const commit = headOf(join(runDir, entry.name));`, and plan.mjs reads roadmap files under the same path. A name from a `--from` file such as `../other` would make the scripts read outside the run folder. Add an exported `safeName(name)` in repos.mjs that returns true only for a single segment matching `/^[A-Za-z0-9._-]+$/` and not `.` or `..`. `repoStatus` returns `{ status: 'missing', reason: 'unsafe name' }` for an unsafe name without touching the disk; plan.mjs skips a repo whose name is unsafe. Add `safeName` to repos.d.mts.
3. plan.mjs:43 `const val = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };`: `--from` given with no value (or followed by another flag) silently falls back to live `gh` calls. When the flag is present and its value is missing or starts with `--`, print the usage line and exit 1. Same rule for `--run`.
4. Tests leave temporary folders behind: tests/devops-studio-repos.test.ts `makeDir()` (line 23) and tests/devops-studio-quotes.test.ts line 9 (`const dir = mkdtempSync(join(tmpdir(), 'quotes-'));`) never remove them. Track the created folders and remove them in `afterAll` with `rmSync(dir, { recursive: true, force: true })`, as tests/devops-studio-plan.test.ts does.

New cases (append):
- repos test: `safeName('api')` true, `safeName('..')` false, `safeName('a/b')` false, `safeName('.')` false; `repoStatus({ name: '../x' }, dir, {})` gives status `missing` with reason `unsafe name`.
- plan test: running plan.mjs with `--run <dir> --from` (no value) exits 1 and prints the usage line; a scope.json repo named `../x` is skipped (no entry in `plan.repos`).

Files: examples/devops-studio/scripts/repos.mjs, examples/devops-studio/scripts/repos.d.mts, examples/devops-studio/scripts/plan.mjs, tests/devops-studio-repos.test.ts, tests/devops-studio-plan.test.ts, tests/devops-studio-quotes.test.ts
