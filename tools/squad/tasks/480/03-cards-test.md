# 480-03: a test keeps the decision cards in their format

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/cards/README.md (the "Index" and "Card format" sections) and two cards, for example cards/RUN-WHERE.md and cards/INC-POSTMORTEM.md (its template headings sit inside a fenced code block), and examples/devops-studio/checklist.md (the DOPnn ids).

The decision cards are the experts' knowledge; a card that drifts from the format, cites a check that does not exist or has an undated source must fail CI.
Write tests/devops-studio-cards.test.ts that reads every `examples/devops-studio/cards/*-*.md` and checks, ignoring text inside fenced code blocks:
1. the first line is `# <ID> · <question>` and <ID> equals the file name without `.md`;
2. the `## ` headings are exactly, in order: Short answer, The ladder, Default by profile, Move up when, Do not adopt when, Minimum good setup, Automate, Where to look, Operate it, Cost levers, Sources;
3. `- **Area**:` is one of runtime, topology, iac, delivery, observability, incidents, data, security, cost, process; `- **Owner**:` is one of cicd, testing, release, runtime, data, security, observability; `- **Last checked**:` is a YYYY-MM-DD date;
4. every DOPnn mentioned exists in checklist.md;
5. every line in Sources that has an http(s) link also has `read YYYY-MM-DD`;
6. every markdown link to a sibling card (`(XXX-YYY.md)` or `(XXX-YYY.md#...)`) points to a file that exists;
7. the Index table in cards/README.md lists every card file exactly once, and nothing else;
8. each card is under 260 lines.
One `it` per rule over all cards, each failure message naming the file and line. This test only reads the example's own files, which is allowed here.

Files: tests/devops-studio-cards.test.ts
