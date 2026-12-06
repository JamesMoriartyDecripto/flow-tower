# 499-04: repos.mjs lists every repo of the organization and blocks a run that misses one

Rules: English only; edit only Files; plain functions, comments say why; JavaScript ESM in the script, TypeScript under vitest in the test, no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Verify: run the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: a DevOps Studio run analyzed 4 of the 5 repos of an organization: the fifth was created after the repo list was written by hand. The tower (examples/devops-studio/devops-studio.tower.yaml, nodes `intake.org` and `intake.allrepos`) now lists the repos from the code host and stops while one is neither cloned nor excluded with a reason. Read the tower's `intake` layer, examples/devops-studio/scripts/stale-cards.mjs (a small CLI in the same style: argument parsing, JSON output, exit codes) and its test tests/devops-studio-freshness.test.ts (style only: do not edit it).

1. New examples/devops-studio/scripts/repos.mjs with two commands:
   - `node repos.mjs list <owner> [<owner>...] --run <dir> [--related <owner/name>]... [--from <file>]`: gets every repo of each owner with `gh api --paginate orgs/<owner>/repos?per_page=100` through `execFileSync('gh', [...])` (GET only; on a 404 retry `users/<owner>/repos`), or, with `--from`, reads that JSON array instead of calling gh (tests and offline runs). `--related` adds a repo of another owner that the code names as a client or a dependency; it is fetched with `gh api repos/<owner>/<name>` or taken from the `--from` array. Writes `<dir>/scope.json` and prints the table.
   - `node repos.mjs check --run <dir>`: reads `<dir>/scope.json`, recomputes every status from disk, rewrites the file, prints the table and exits 1 when any repo is `missing`, 0 otherwise.
2. Each repo entry: `{ fullName, name, owner, archived, createdAt, pushedAt, defaultBranch, related, status, commit, reason }` from the API fields full_name, name, owner.login, archived, created_at, pushed_at, default_branch. Status, computed by an exported pure function `repoStatus(entry, runDir, excludes)`:
   - `cloned` when `<dir>/<name>` is a git work tree (`git -C <path> rev-parse HEAD` succeeds); `commit` is that HEAD;
   - `excluded` when `<dir>/exclude.json` (an object `{ "<owner/name>": "<reason>" }`) has the full name with a non-empty reason; `reason` is that text;
   - `missing` otherwise. A cloned repo listed in exclude.json is `cloned`.
   Archived repos are listed like the others (the user excludes them with a reason or clones them).
3. Export `buildScope(apiRepos, runDir, { related, excludes, date })` returning `{ date, owners, repos }` (repos sorted by fullName) so the test can call it without gh. Add examples/devops-studio/scripts/repos.d.mts with the types of the exports, like the other `.d.mts` files.
4. The printed table: one line per repo `<status padded to 8> <fullName> <commit 7 chars or reason or ->`, then `repos: <n>, cloned: <n>, excluded: <n>, missing: <n>`.
5. New tests/devops-studio-repos.test.ts with a temp folder (`mkdtempSync(join(tmpdir(), 'repos-'))`): an API array of three repos of owner `acme` (`api`, `web`, `old` archived) and a related `other/client`. `api` and `client` are git repos with one commit inside the run folder; exclude.json excludes `acme/old` with reason `archived, not deployed`. Cases:
   - buildScope gives `api` and `client` cloned with their 40-char commit, `old` excluded with the reason, `web` missing; `client` has `related: true`;
   - an exclude entry with an empty reason does not exclude;
   - `list acme --run <dir> --related other/client --from <file>` writes scope.json with 4 repos and exits 0 (list never fails on missing);
   - `check --run <dir>` exits 1 and prints `missing` and `acme/web`; after `git init` and a commit in `<dir>/web` it exits 0 and prints `missing: 0`.

Files: examples/devops-studio/scripts/repos.mjs +, examples/devops-studio/scripts/repos.d.mts +, tests/devops-studio-repos.test.ts +
