# 518d-01: voice sees the links of a node, not only its local files

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines (voice.ts is already over: add as little as possible there); never empty an existing test file, change only the assertions this task changes on purpose.
Read src/app/voice/tools.ts (filesOf at the bottom, node_files, node_info, faceOf, open_file, runToolAsync), src/app/voice/referents.ts (filesOf, runItsFile), src/app/hud/Inspector.tsx (the 'flow-tower:tab' listener, Files), src/core/types.ts (ResolvedNode, ResourceDef), tests/voice-tools.test.ts (setup).
Verify: `run typecheck` and `run test` on tests/voice-node-files.test.ts, tests/voice-tools.test.ts and tests/voice-referents.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): the Files tab lists files and resources, and a resource may be a link (`url`, no `path`). Voice only looks at paths, so for a node with one link it said "no linked files" while the tab showed one. filesOf also exists twice.

1. New src/app/voice/node-files.ts:
   - `filesOf(n)`: moved here unchanged; tools.ts and referents.ts import it and lose their copies.
   - `linksOf(n)`: `{ label, kind, url }[]` of the resources that have a url.
   - `showFilesTab()`: dispatches `new CustomEvent('flow-tower:tab', { detail: 'files' })` on window in the next animation frame (setTimeout 16 without requestAnimationFrame, as library_filter does in tools.ts); does nothing when `window` is undefined at that moment.
2. Inspector.tsx: the 'flow-tower:tab' listener also accepts a Tab name as detail: it opens that tab when it is in `open`, else leaves the tab as it is. Numbers work as now.
3. tools.ts:
   - node_files answers `{ node, files: [{ number, path, not_generated_yet? }], links: [{ label, kind, url }] }` (not_generated_yet: true only for a path in missingOptional). When the node is on the tower on screen and has a file or a link, it also calls show() for it and showFilesTab(). Tool description: 'The files of a node, numbered from 1, and its links (web pages: a label, a kind and a URL). Selects the node and opens its Files tab.'
   - node_info adds `links: <count>` next to files. compare_nodes: faceOf adds `links` the same way.
   - open_file and read_file, when the asked file does not exist: error `The node has F file(s) and L link(s). Links open in the browser when the user clicks them in the Files tab.`
4. referents.ts runItsFile: with no local file but some links, call showFilesTab() and return `${node.label}: L link(s) in the Files tab: ${labels joined with ', '}` ('1 link', '2 links'). With neither: unchanged.

New test file tests/voice-node-files.test.ts (build nodes by copying one of a loaded example and setting files/resources; put the tower in the store as tests/voice-tools.test.ts does): node_files lists a url resource under links and a path resource under files; node_info counts both; read_file on a links-only node gives the new error; runItsFile on a links-only node names the link; a node with nothing still says 'has no files'; not_generated_yet is set only for a missingOptional path.

Skills: tests

Files: src/app/voice/node-files.ts+, src/app/voice/tools.ts, src/app/voice/referents.ts, src/app/hud/Inspector.tsx, tests/voice-node-files.test.ts+, tests/voice-tools.test.ts (optional)
