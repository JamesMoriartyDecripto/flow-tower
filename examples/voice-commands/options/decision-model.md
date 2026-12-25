# Decision model: act or ask the agent

Used between the local parser and the voice agent (#518). The parser knows fixed phrases and names; an LLM turn takes 2 s or more. A decision model picks one of the options it is given and returns a probability for each, so the app can act only when it is sure.

One `POST https://openrouter.ai/api/v1/decisions` asks two `choice` questions about the transcript: which action (go to a layer, go to a node, map, back, next, scroll, …, a question for the agent, not for the app) and which layer or node of the open tower. The score is the lower of the two probabilities.

- **At or above the threshold (0.7):** the action runs through the same code as a parser command.
- **"Not for the app" (noise, thanks, talk with someone else):** needs 0.9, because ignoring a real request is worse than answering noise.
- **Anything else** (a question, a lower score, an error, over 2.5 s): the agent, as before.

## Benchmark of 2026-12-25

100 purpose-written phrases in Italian and English, twice each, on two example towers, with thresholds chosen on the first tower and checked on the second. The parser goes first. Small sample: read close results as ties.

| Model, threshold | Right | Wrong action | Sent to the agent | Median time | $ per 1000 |
|---|---|---|---|---|---|
| Parser alone | 43% | 1% | 72% | 0 s | 0 |
| **`google/gemini-decision-2`, 0.7 (default)** | 95% | 1% | 24% | 0.3-0.4 s | 0.27 |
| `nace-ai/drex-max-v2`, 0.7 | 93% | 3% | 22% | 0.4 s | 0.15 |
| `liquid/d1.3-ultra`, 0.6 | 90% | 3% | 25% | 0.3 s | 0.09 |
| `typesafe/jev-1.16`, 0.7 | 86% | 1% | 33% | 0.2 s | 0.07 |

A tower of 141 nodes, the largest example, was answered in about 0.6 s.

## Change it

`FLOW_TOWER_DECISION_MODEL` picks another model, `off` removes the step. `FLOW_TOWER_DECISION_THRESHOLD` (0 to 1) sets how sure it must be. A threshold is not portable: each model's probabilities mean something different.
