# 499-08: every file of devops-studio is linked from the tower

Rules: English only; edit only Files; comments say why; TypeScript under vitest, no new dependencies (the `yaml` package the repo already uses parses the tower). Each `it` with { timeout: 20000 } as its second argument. New test file only; never rewrite another test. Verify: run tests/devops-studio-tower-links.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Read first: examples/devops-studio/devops-studio.tower.yaml (`layers[].nodes[].files` and `prompts.<key>.file`, paths relative to the tower's folder), tests/devops-studio-cards.test.ts (how a test finds the example folder with `fileURLToPath(import.meta.url)`).

Why: the tower is the map of the example and the code follows it. Until now it linked 20 of 83 files; a file added later without a node that links it would drift out of the map unnoticed.

1. New `tests/devops-studio-tower-links.test.ts`:
   - collect every file under examples/devops-studio recursively, as a path relative to that folder with `/` separators, skipping: the folder `towers/`, files ending in `.d.mts`, and `devops-studio.tower.yaml` itself;
   - collect the linked paths: every entry of `files` of every node of every layer, and every `file` of `prompts`;
   - it 'links every file of the example from a node': the list of files not linked is `[]` (put the list in the assertion so a failure names the files);
   - it 'links only files that exist': every linked path exists on disk (list the missing ones in the assertion).

Files: tests/devops-studio-tower-links.test.ts+
