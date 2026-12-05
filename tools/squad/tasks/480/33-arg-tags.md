# 480-33: base image tags built from ARG values

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): step 31 made a tag with no digit count as floating (`node:alpine`), which is right, but `FROM node:${NODE_VERSION}-alpine` now also counts as `pinned: 'none'`, because the tag text `${NODE_VERSION}-alpine` holds no digit. Many Dockerfiles take the version from an `ARG` declared before `FROM`, so DOP11 would report "base image not pinned" on images pinned through an ARG default.

Read examples/devops-studio/scripts/detect-files.mjs (the Dockerfile FROM parsing) and tests/devops-studio-files.test.ts (the step-31 pinning cases).

1. Before judging the tag, replace `${NAME}`, `${NAME:-default}` and `$NAME` in the FROM image with the value of an `ARG NAME=value` declared earlier in the file (the last one before that FROM), and for `${NAME:-default}` with no ARG value, the default. The recorded `image` stays the text as written.
2. A FROM whose image still holds a variable after that (an ARG with no value, set only at build time) is `pinned: 'arg'`, which DOP11 does not report as unpinned; add `'arg'` to `DockerFrom.pinned` in facts.d.mts.

Tests (append):
- `ARG NODE_VERSION=20\nFROM node:${NODE_VERSION}-alpine` is `pinned: 'tag'`.
- `ARG NODE_VERSION=lts\nFROM node:${NODE_VERSION}-alpine` is `pinned: 'none'`.
- `ARG BASE\nFROM ${BASE}` is `pinned: 'arg'`.
- `FROM node:alpine` stays `'none'` and `FROM node:20-alpine` stays `'tag'`.

Files: examples/devops-studio/scripts/detect-files.mjs, examples/devops-studio/scripts/facts.d.mts, tests/devops-studio-files.test.ts
