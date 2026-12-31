# 588 06: install-skill installs flow-tower-trace too

Rules: English only; edit only the files named below; no new comment.
Read bin/flow-tower.js lines 155-200, tests/cli.test.ts lines 590-640, skills/flow-tower-trace/SKILL.md.
Reuse: the list `others` in bin/flow-tower.js.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.

Why (#588): the skill skills/flow-tower-trace exists, and `flow-tower install-skill` copies a fixed list of skills that does not name it.

1. bin/flow-tower.js: add `'flow-tower-trace'` to the list `others`, after `'flow-tower-optimize'`.
2. tests/cli.test.ts: add it to the list of names the test of install-skill goes through.
3. grep bin/, src/cli/ and tests/ for any other fixed list that has `flow-tower-optimize`, and add it there when it is a list of all the skills; say in the report what you found.

Files: bin/flow-tower.js, tests/cli.test.ts
