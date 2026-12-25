# 518h-03: the nested-tower camera test picks a real layer

Rules: English only; edit only the file named below; no lint or type suppression; the other tests in the file stay as they are.
Read e2e/camera.spec.ts, the last test.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish. The spec itself is run by the lead.

Why (#518): `reduce(..., -1)` starts from -1, which is always farther from the middle than any real layer, so `index` stays -1 and `layers[index]` is undefined.

1. In "coming back from a nested tower aims at the node that opened it": map to the indexes of the layers that have a node with `tower`, sort them by distance from `middle`, farthest first, and take the first. Expect it to be defined with a message ("dev-squad has a node with a nested tower"). Nothing else changes.

Files: e2e/camera.spec.ts
