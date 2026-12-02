# 464-01: failure comments never post local paths

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself. Verify: run test on tests/squad-runner-core.test.ts.
Read tools/squad/runner-core.mjs (SECRETS and scrub, lines 75-85), tests/squad-runner-core.test.ts (describe('scrub'), line 54).

Why: the runner's failure comments are public. A red step's output names the role log in the user folder and the temp folder of the check output, so every red run posts the machine's home folder and user name. scrub removes keys and tokens, not paths.

1. In tools/squad/runner-core.mjs, import homedir and tmpdir from node:os and realpathSync from node:fs. Build once at module load a list LOCAL_PATHS of [prefix, label] pairs: homedir() labelled ~ and tmpdir() labelled <tmp>, each also under its realpathSync form when that differs (macOS /var is /private/var); a realpath that throws is skipped. Sort the list longest prefix first, so a temp folder inside the home keeps its <tmp> label.
2. Change the signature to `export function scrub(text, paths = LOCAL_PATHS)`: after the SECRETS replacements, replace every occurrence of each prefix with its label (split/join, no regex built from the path), skipping any prefix of length 1 or less (a home of / must not eat every path). Comment why: the issue is public.
Append to tests/squad-runner-core.test.ts in describe('scrub'): `scrub(\`log ${homedir()}/x/run.log out ${tmpdir()}/squad-1\`)` contains neither homedir() nor tmpdir() and contains ~/x/run.log and <tmp>/squad-1; scrub('a /home/u/b', [['/home/u', '~']]) is 'a ~/b'; scrub('/a/b', [['/', '~']]) is '/a/b'.
Files: tools/squad/runner-core.mjs, tests/squad-runner-core.test.ts
