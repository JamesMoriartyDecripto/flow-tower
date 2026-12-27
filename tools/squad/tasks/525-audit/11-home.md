# 525-audit 11: the user's folder, and styles that stay in their space

Rules: English only; edit only the files named below; plain .mjs in tools/squad, TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression. Every new test must fail on the code as it is now: write it first, see it red, then fix.
Read tools/squad/redact.mjs, src/core/redact.ts, tests/squad-redact.test.ts, tests/trace-redact.test.ts, src/app/trace/trace.css.
Verify: `run typecheck`, `run test` on the two test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): the rule of step 06 names what may stand before /home, and misses common places, so the user's folder is stored in clear.

1. HOME, first alternative, in both files: turn the lookbehind around. /home/<name> and /Users/<name> (also after /var or /mnt/<letter>) match unless the character before is one of letter, digit, `_`, `.`, `~`, `/`, `-`; and they match after these even so: `file://`, the escapes `\n`, `\t`, `\r` written as two characters, and the compiler flags `-I` and `-L`. Now hidden: `HOME=/home/ann/x`, `PATH=/usr/bin:/home/ann/bin`, `host:/home/ann/x`, `a,/home/ann/x`, `>/home/ann/log`, `first\n/home/ann/x` inside JSON kept as text, `-I/home/ann/include`. Unchanged: `src/pages/home/Banner.tsx`, `https://github.com/home/x`, `./home/x`, `../Users/list.ts`.
2. PASSWORD and UNQUOTED_PASSWORD also take names ending in `_pass`, with the same limits on the value: `DB_PASS=hunter22x` is hidden.
3. trace.css: `.err` and `.link` are written for the whole app, because the file is loaded into the page: scope both under `.trace`.

Files: tools/squad/redact.mjs, src/core/redact.ts, tests/squad-redact.test.ts, tests/trace-redact.test.ts, src/app/trace/trace.css
