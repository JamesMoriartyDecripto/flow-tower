# 525-view 20a: an opened file keeps its texts to itself

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{texts,opened,store}.ts, src/app/trace/{RawText,Share,EventDetails}.tsx, tests/trace-text.test.ts, tests/trace-share.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-text.test.ts and tests/trace-share.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): the texts of a .tower file go into the same map as the texts of this machine's jobs, by a hash that the file itself declares. A file made on purpose can so put a false prompt inside a local job, and a file's job can pull a local text into what is saved from it.

1. OpenedJob holds its own `texts`; setTexts, fileTextOf and the two shared maps for files go away. RawText and Share read a text of an opened job only from that job's texts (never from the server), and a text of a local job only from textOf. Tests: a file that declares the hash of a local text does not change what the local job shows; saving an opened job again keeps its texts and asks the server for none; a text the file left out stays absent.
2. In EventDetails a finding shows its `file` under what it says, in `.dim`, when it has one.

Files: src/app/trace/texts.ts, src/app/trace/opened.ts, src/app/trace/store.ts, src/app/trace/RawText.tsx, src/app/trace/Share.tsx, src/app/trace/EventDetails.tsx, tests/trace-text.test.ts, tests/trace-share.test.ts
