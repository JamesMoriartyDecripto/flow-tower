# 480-30: multi-line Joi schemas, limiter definitions that are not mounts

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the rescan after step 29 still misses two things in a common Express boilerplate:
- the env schema is written over two lines, `const envVarsSchema = Joi.object()` and then `  .keys({ NODE_ENV: ..., JWT_SECRET: ... })`, so no env read is found and DOP34 reports "no env reads";
- `const authLimiter = rateLimit({ ... })` in `src/middlewares/rateLimiter.js` is recorded as a rate limit with no gate, so DOP33 reports "rate limiter mounted", although the only mount, `app.use('/v1/auth', authLimiter)`, sits inside `if (config.env === 'production') {` and is recorded as gated. Creating a limiter is not mounting it.

Read examples/devops-studio/scripts/detect-code.mjs (schemaEnvReads, the rate-limit lines), checks-rules.mjs (DOP33), facts.d.mts, and tests/devops-studio-code.test.ts, tests/devops-studio-checks.test.ts.

1. schemaEnvReads: a line ending in `Joi.object()` or `z.object()` (after `const|let|var <name> =`) whose next non-blank line starts with `.keys({` (spaces allowed) is a schema start: the keys are read from that next line on, with the name from the first line, under the same rule as today (the name must be validated against process.env).
2. Rate limits: a line that assigns a limiter call to a name (`const|let|var <name> = <limiter call>(`, where the call is one RATE_CALL matches) is recorded with `definition: true` (declared optional in facts.d.mts). DOP33 decides on the entries without `definition` when there is at least one; with only definitions it keeps today's behaviour.

Tests (append):
- code: `const envVarsSchema = Joi.object()\n  .keys({\n    JWT_SECRET: Joi.string().required(),\n  })\n  .unknown();\nconst { value } = envVarsSchema.prefs({ errors: { label: 'key' } }).validate(process.env);\n` gives an env read `JWT_SECRET`.
- code: `const authLimiter = rateLimit({ windowMs: 1000, max: 20 });` gives a rate limit with `definition: true`.
- checks: DOP33 with rate limits `[{ path: 'src/middlewares/rateLimiter.js', line: 3, definition: true }, { path: 'src/app.js', line: 50, gated: true }]` and no credential lookups fails with "mounted only in some environments"; with only the definition it passes as today.

Files: examples/devops-studio/scripts/detect-code.mjs, examples/devops-studio/scripts/checks-rules.mjs, examples/devops-studio/scripts/facts.d.mts, tests/devops-studio-code.test.ts, tests/devops-studio-checks.test.ts
