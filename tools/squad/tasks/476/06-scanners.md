# 476-06: scanners.mjs adds the findings of installed scanners to facts.json

Rules: English only; edit only Files; preserve existing work; write the minimum. Plain Node 22 ESM, no dependencies. Under 400 lines. Size: write each file with write_file in parts of at most 80 lines: the first part with write_file, each next part appended with edit_file (old = the file's last line). A longer single call gets cut and is lost. Verify: run test on tests/devops-studio-scanners.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.
Read examples/devops-studio/scripts/inventory.d.mts, examples/devops-studio/scripts/checks.mjs (DOP11, DOP12 predicates), tests/devops-studio-inventory.test.ts.

Why (#476): scanners find what line scans cannot (secrets in history, known vulnerabilities). They are optional: a missing one is reported, never an error.

CLI: `node examples/devops-studio/scripts/scanners.mjs <facts.json> [--out facts.json]` (default: rewrite in place). For each repo in facts.repos, sets `repo.scanners = { gitleaks, osv, hadolint, actionlint }`, each `{ ran: true, findings: [...] }` or `{ ran: false, reason: string }`.
1. Find a tool with `which`-like PATH lookup (execFileSync of the tool with `--version`, ENOENT -> not installed). Spawn with execFileSync, args as an array, no shell, timeout 300000, maxBuffer 64 MB, cwd = repo.root.
2. gitleaks: `gitleaks git <root> --report-format json --report-path <tmp file> --redact --no-banner --exit-code 0` (when repo.commit is null use `gitleaks dir <root>` with the same flags). Read the JSON array; keep ONLY { path: File relative to root, line: StartLine, rule: RuleID, commit: Commit }. Never copy Secret, Match, Line or any other field: add a test that a fake report with those fields produces findings without them.
3. osv-scanner: `osv-scanner scan source -r <root> --format json`; exit code 1 means vulnerabilities were found and stdout is still the report. Findings: one per package per vulnerability group: { path: source.path relative to root, package: name, version, ecosystem, ids: group ids }.
4. hadolint: for each repo.dockerfiles path, `hadolint --format json <path>`; non-zero exit with JSON stdout is normal. Findings { path, line, rule: code, level }.
5. actionlint: when repo.ci has GitHub workflows, `actionlint -format '{{json .}}'` with cwd root; findings { path: filepath, line, rule: kind, message }.
6. A tool that exits with unparseable output -> { ran: false, reason: 'output not JSON: <first 200 chars of stderr>' }.
7. Update checks.mjs: DOP12 fails on any gitleaks finding (evidence path, line, rule; still also env files), and stays as it was when gitleaks did not run but adds note 'gitleaks not run'; DOP11 fails on any hadolint finding with level 'error'; DOP13 notes osv findings count in evidence (the pass rule stays the CI step + bot).

Tests (tests/devops-studio-scanners.test.ts): put fake executables (small node scripts with `#!/usr/bin/env node`, chmod 755) named gitleaks, osv-scanner, hadolint, actionlint in a temp bin dir, and run scanners.mjs with PATH set to that dir plus the dir of process.execPath. Each fake prints a canned report (gitleaks writes to the --report-path argument). Assert the parsed findings, that no Secret/Match value appears anywhere in the output file, and that with an empty PATH-dir every scanner is { ran: false } and the run still exits 0.
Files: examples/devops-studio/scripts/scanners.mjs, examples/devops-studio/scripts/checks.mjs, tests/devops-studio-scanners.test.ts
