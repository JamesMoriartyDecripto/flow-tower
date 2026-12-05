# 495-01: service tests use the placeholder user `ada`

Rules: English only; edit only Files; change only the lines this task names; never rewrite or empty a test file. Verify: run the three test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#495): the fake service environment in three tests uses a specific Linux user name. A public repository's fixtures should use a placeholder. Behaviour does not change.

1. tests/service.test.ts:31, tests/service-linux.test.ts:25 and tests/service-status.test.ts:23: the `user:` value of the fake environment becomes `'ada'`.
2. tests/service.test.ts:76 and tests/service-linux.test.ts:119: the expected text becomes `'loginctl enable-linger ada'`.
3. Afterwards the old user name must not appear anywhere in the three files (check with grep for the value you replaced).

Files: tests/service.test.ts, tests/service-linux.test.ts, tests/service-status.test.ts
