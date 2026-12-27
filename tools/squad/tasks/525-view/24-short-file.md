# 525-view 24: prove what a file without prompts leaves out

Rules: English only; edit only the file named below; append to it, never rewrite its tests; no lint or type suppression.
Read tests/trace-file.test.ts and `shapedJob`, `shortRun`, `shortEvent` in src/core/trace-file.ts.
Verify: `run typecheck`, `run test` on tests/trace-file.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): the final verification found that only the inputs of a run are checked. A file saved without prompts must not carry a tool's input or output, or a model's text.

1. Add one test: a job whose run has inputs and a step with an input and an output, and a model event with a text, all four with a different body in `texts`. Pack it with `full: false`, unpack it, and expect that the opened file has none of the four references and none of the four bodies: search the JSON of the whole opened file for each body and each hash. The same job packed with `full: true` has all four.

Files: tests/trace-file.test.ts
