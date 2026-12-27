# 525-audit 06: redaction that keeps file names and knows more keys

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components, plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; every file under 400 lines; the zustand state is never mutated. Every new test must fail on the code as it is now: write it first, see it red, then fix.
Read tools/squad/redact.mjs, src/core/redact.ts, tests/squad-redact.test.ts, tests/trace-redact.test.ts.
Verify: `run typecheck`, `run test` on the two test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): `src/pages/home/Banner.tsx` is stored as `src/pages~`: the name is lost for good. And Flow Tower's own hub tokens are not hidden.

1. HOME matches only at the start of a path: /home/<name> and /Users/<name> when the character before is none, a space, a quote, a bracket, `=`, `:`, `,` or the third slash of `file:///`, and also under the roots /var/home and /mnt/<letter>/Users. `src/pages/home/Banner.tsx` and `https://github.com/home/x` stay as they are; `/home/ann/x`, `file:///home/ann/x`, `"/Users/ann/x"` and `/mnt/c/Users/ann/x` still lose the name.
2. SECRET also knows: ft_<id>_<secret> (the shape in src/server/share-actions.ts tokenId, secret of 16 or more), hf_, gsk_, xai-, whsec_, tskey-, SG., GOCSPX-, pypi-. NAMED also takes names ending in _KEY or _PASS and `private_key`; BEARER also takes `token` after Authorization; a PGP private key block goes like PEM. Every repetition keeps a limit.
3. Both files stay the same: a test reads the two sources and compares their regex literals one by one, so a change in one alone is red.
4. One sample for each alternative of SECRET (built by joining strings, so secret scanners stay quiet), each asserted in both redactors. A text of 1 MB without spaces ends in under 5 s.

Files: tools/squad/redact.mjs, src/core/redact.ts, tests/squad-redact.test.ts (optional), tests/trace-redact.test.ts (optional)
