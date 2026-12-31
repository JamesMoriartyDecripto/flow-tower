# 588 p2-09: no comment on a private helper

Rules: English only; edit only the file named below; change no behaviour and no name.
Read src/app/trace/judge.ts, tools/squad/skills/code-standards.md (rule 7).
Reuse: nothing to reuse.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): the review found two doc comments on functions that are not exported. Rule 7 does not allow them.

1. src/app/trace/judge.ts: delete the comment over `sentenceOf` and the one over `laterSetback`. Every other line stays.

Files: src/app/trace/judge.ts
