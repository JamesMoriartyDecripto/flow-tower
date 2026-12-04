# 476-04: inventory.mjs: walk the repos and write facts.json

Rules: English only; edit only Files; preserve existing work; write the minimum. Plain Node 22 ESM, no dependencies: node:fs, node:path, node:child_process only. Comments explain why.
Size: each file you write stays under 150 lines. Write a file with write_file in parts of at most 80 lines: the first part with write_file, each next part appended with edit_file (old = the file's last line). A longer single call gets cut and is lost.
Verify: run test on tests/devops-studio-inventory.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#476): the DevOps Studio's facts come from code, never from a model. The scripts only READ the target repos: never install, build or run anything from them.

Read examples/devops-studio/scripts/inventory.d.mts, detect-files.mjs, detect-ci.mjs, detect-code.mjs (their exports), examples/tower-optimizer/scripts/check-quotes.mjs (CLI guard `import.meta.url === pathToFileURL(argv[1]).href`).

CLI: `node examples/devops-studio/scripts/inventory.mjs <repo-dir>... [--out facts.json]` (stdout when no --out). Exit 1 with a message if a dir does not exist.
Declare inventoryRepo and inventory in the existing inventory.d.mts (append, keep the interfaces). Export `inventoryRepo(dir)` -> RepoFacts and `inventory(dirs)` -> Facts. Walk rule 1: 1. Walk with readdirSync recursively; skip `.git`, `node_modules`, `vendor`, `dist`, `build`, `.venv`, `target`, and files over 1 MB. Never follow symlinks (lstat). Read each file once and pass it to the detect functions; source files are the `languages` extensions; isTest when a path segment is test, tests, __tests__, spec, fixtures. `commit` from `git rev-parse HEAD` (execFileSync, args array, cwd dir, stdio ignored on error -> null). `protection: null`.
Rule 11: 11. map.links: for each repo, a string literal or env default containing another repo's name as a hostname (`http://<name>` or `<name>:port`) -> link from this repo to that one, via 'http'. Use the `hosts` from scanSource.
Append to tests/devops-studio-inventory.test.ts (timeout 20000): two temp repos built with writeFileSync: A (git init, one commit, with a package.json, a Dockerfile, a workflow, src/db.js with a credentialed mongodb+srv URI, src/app.js calling `http://repo-b:8080/`), B named repo-b (no git). Assert A's commit is 40 hex and B's null, A's manifests and dockerfiles are filled, map.links has A -> repo-b, the CLI with --out writes JSON that does not contain the password, and a missing dir exits 1.
Files: examples/devops-studio/scripts/inventory.mjs, examples/devops-studio/scripts/inventory.d.mts, tests/devops-studio-inventory.test.ts
