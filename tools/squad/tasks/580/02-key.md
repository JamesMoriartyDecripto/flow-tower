# 580 02: each call opens its own texts, in view

Rules: English only; edit only the file named below; TypeScript strict; no new comment.
Read src/app/trace/EventDetails.tsx lines 1-20 and 110-175, src/app/trace/RawText.tsx.
Reuse: React `key`, as `Details.tsx` already does for `EventDetails` (`key={open.id}`).
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#580): `RawText` keeps the text it loaded in state. `CallDetails` is not remounted when `call` changes, so the second call shows the texts of the first.

1. EventDetails.tsx: `<CallDetails key={call} … />`.
2. `CallDetails` scrolls its `<section>` into view once, when it mounts: a ref and an effect with no dependencies in its list, `scrollIntoView({ block: 'nearest' })`. The hooks come before the early return for a missing step.

Files: src/app/trace/EventDetails.tsx
