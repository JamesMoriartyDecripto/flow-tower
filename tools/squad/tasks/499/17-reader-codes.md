# 499-17: check-reader.mjs reads a card code as one abbreviation

Rules: English only; edit only Files; comments say why; no new dependencies. Each new `it` with { timeout: 20000 } as its second argument. Append new cases to tests/devops-studio-reader.test.ts; never rewrite or empty an existing test. Verify: run tests/devops-studio-reader.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why: on a real report, examples/devops-studio/scripts/check-reader.mjs split card codes such as `SEC-SECRETS`, `PROC-TEAM` and `RUN-WHERE` at the hyphen and asked the Glossary for SEC, SECRETS, TEAM and WHERE, which are not abbreviations. A card code is one term and the Glossary defines it as one.

1. In the abbreviation rule of `readerGaps`, a run of parts joined by `-`, where every part is made only of capital letters and digits and starts with a capital letter (`CD-PIPELINE`, `SEC-SECRETS`, `OBS-ALERTS-SLO`), is one abbreviation, checked whole against the Glossary (gap `glossary: SEC-SECRETS is not defined`), and its parts are not checked alone. A part that starts with a digit (`R-126`) ends the run: `R-126` is not a card code, and its letters alone are shorter than two, so it asks for nothing as before. Trailing digits are dropped only from a token without a hyphen, as before.
2. Append cases: `SEC-SECRETS` in the body with `SEC-SECRETS` in the Glossary passes; undefined, it gives exactly `glossary: SEC-SECRETS is not defined` and no gap for SEC or SECRETS; `OBS-ALERTS-SLO` is one term; `R-126` gives no glossary gap.

Files: examples/devops-studio/scripts/check-reader.mjs, tests/devops-studio-reader.test.ts
