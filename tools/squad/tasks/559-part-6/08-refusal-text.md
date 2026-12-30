# 559 part 6, 08: the refusal names the right roles

Rules: English only; edit only the files named below; no new comment.
Read tools/squad/mode.mjs lines 1-20, then the one line in each test file that holds `needs tools:`.
Verify: `run typecheck`, `run test tests/squad-mode.test.ts`, `run test tests/squad-roles.test.ts`, `run test tests/squad-oneshot.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

The two refusals say `--oneshot/--batch are for reviewer, security and lead-judge, --batch for reviewer and security`, which contradicts itself: the lead judge has no batch. The exact texts are:
- `the coder needs tools: --oneshot is for reviewer, security and lead-judge, --batch for reviewer and security`
- `<role> needs tools: --oneshot is for reviewer, security and lead-judge, --batch for reviewer and security`

Files: tools/squad/mode.mjs, tests/squad-mode.test.ts, tests/squad-roles.test.ts, tests/squad-oneshot.test.ts
