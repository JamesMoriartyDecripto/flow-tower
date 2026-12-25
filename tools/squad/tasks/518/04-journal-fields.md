# 518-04: the voice journal records who handled a turn, with which model and how sure it was

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/server/voice-memory.ts, src/app/voice/journal.ts (lines 95-125), src/core/voice-intents.ts, tests/voice-journal.test.ts (lines 1-60, how a store is made in a temp folder).
Verify: `run typecheck` and `run test` on tests/voice-journal-route.test.ts and tests/voice-journal.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#518): the maintainer wants to read how voice behaves in real use. The journal (opt-in, text only) does not say which model answered, what the decision model chose, or how sure it was.

1. src/server/voice-memory.ts:
   - JournalEntry.route also accepts 'decision'; append() keeps it (an unknown route still becomes 'parser').
   - JournalEntry gets `model?: string` (the chat model of an agent turn), `sttModel?: string`, and `decision?: { model: string; action: string; target?: string; p: number; ms?: number; cost?: number; threshold?: number }`: what the decision model said, kept also when the turn went on to the agent.
   - append() cleans them like the rest: strings through clean() with max 80 (target 120); numbers must be finite and not negative; p must be from 0 to 1. A decision without a string model, a string action and a valid p is left out whole, and the entry is still written.
   - stats(): `cost` and `costPerTurn` also count decision.cost.
2. src/app/voice/journal.ts: the Turn interface gets the same three fields and the 'decision' route.

New test file tests/voice-journal-route.test.ts, with a store in a temp folder removed at the end:
- an entry with route 'decision' and a full decision is read back equal;
- an agent entry with model, sttModel and a decision keeps all three;
- decision with p 1.2, with p 'x', or without an action: the entry is written without `decision`;
- route 'other' reads back as 'parser';
- stats().cost is the sum of cost 0.001, sttCost 0.0001 and decision.cost 0.0002 (toBeCloseTo).

Skills: tests

Files: src/server/voice-memory.ts, src/app/voice/journal.ts, tests/voice-journal-route.test.ts+
