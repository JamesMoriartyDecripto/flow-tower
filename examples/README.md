# Examples

Every example is a real, validated tower: each prompt, script, config and log it references exists, and each folder has a README with its sources. Open one with `node bin/flow-tower.js examples/<folder>`, or all of them with `npm run dev`.

**Writing a new tower?** Copy the closest example below rather than reading them all.

A tower of your own project goes in your project or your hub's `towers/` folder, not here, unless anonymised into an example with its README and sources.

## Starters

One short file each: the smallest models to copy (more in [`starters/`](starters)).

| Folder | Layers | Use it as a model for |
|---|---|---|
| [`starters/single-agent`](starters/single-agent) | 1 | The smallest useful tower: one agent in a tool loop |
| [`starters/rag-bot`](starters/rag-bot) | 2 | Offline pipeline feeding an online flow, one cross-layer link, cron + chat triggers |
| [`starters/pr-reviewer`](starters/pr-reviewer) | 3 | CI agent: webhook trigger, sandbox, human approval |
| [`starters/voice-assistant`](starters/voice-assistant) | 3 | On-device runtimes around a cloud model, data sensitivity |

## Agent systems

Presets by pattern: real multi-agent systems, one per architecture.

| Folder | Layers | Use it as a model for |
|---|---|---|
| [`dev-squad`](dev-squad) | 8 | A coding squad on one OpenRouter key, led by your own session in any harness: plan, steps, packed review, merge gate |
| [`game-studio`](game-studio) | 14 | Very large system: many departments, nesting depth 2, stress test |
| [`course-studio`](course-studio) | 12 | Content production: parallel writers, review board, publishing |
| [`web-studio`](web-studio) | 8 | Product build with separate frontend and backend sub-towers, client approvals, Lighthouse / axe evals, canary rollout |
| [`sre-incident`](sre-incident) | 5 | Event-driven ops: webhook per alert, investigation split from remediation, approval with timeout, postmortem |
| [`fraud-desk`](fraud-desk) | 5 | Regulated decisions: hard pre-checks, escalation thresholds, append-only audit, PII retention, shadow rollout |
| [`deep-research`](deep-research) | 5 | Dynamic fan-out (1–10 parallel subagents), per-role models, budgets, evals |
| [`co-scientist`](co-scientist) | 5 | Long-running queue-driven loop, tournament ranking, scientist in the loop |
| [`airline-support`](airline-support) | 5 | Peer handoffs, guardrails that trip, browser UI vs server agents over HTTP |
| [`chief-of-staff`](chief-of-staff) | 5 | Ambient agent: event + cron triggers, notify / question / review human-in-the-loop, memory, audit hooks |
| [`browser-worker`](browser-worker) | 5 | Computer-use agent: browser runtime, live-view takeover, session recordings, TTLs |
| [`agent-council`](agent-council) | 5 | Multi-expert deliberation: coordinator selects experts, 3 structured rounds, synthesis with dissent register, per-role models on OpenRouter |
| [`a2a-concierge`](a2a-concierge) | 5 | Agents from different frameworks over A2A, one sub-tower per remote agent |
| [`legal-diligence`](legal-diligence) | 5 | Per-document fan-out, approvals at every step, confidential EU-resident data |
| [`jev-agent`](jev-agent) | 5 | Decision-model harness: typed decisions with thresholds, LLM only where text is needed, code enforces |
| [`social-studio`](social-studio) | 6 | Social media operations: per-platform fan-out and API quotas, approval gates, comment/DM triage, weekly loop |
| [`ai-video-studio`](ai-video-studio) | 7 | Async media generation: per-shot sub-tower, render jobs with polling / webhooks, per-shot budgets that downgrade, consent and C2PA labelling |
| [`ebook-studio`](ebook-studio) | 7 | Publishing pipeline: per-chapter writing sub-tower with continuity checks, editorial approvals, EPUB build and validation, store AI-disclosure rules |
| [`mobile-studio`](mobile-studio) | 8 | Mobile release engineering: iOS and Android sub-towers, device matrix, store review waits, phased rollout with crash-rate guard, OTA updates |
| [`marketing-studio`](marketing-studio) | 8 | Spend-controlled marketing: paid-media optimization sub-tower with spend guard and approval thresholds, lifecycle email, lead scoring, measurement loop |
| [`sales-pipeline`](sales-pipeline) | 8 | B2B sales from prospect to invoice: lawful-basis checks for EU/Italian outreach, outreach sequence sub-tower, discount and contract approvals, e-signature, invoice handoff |
| [`invoicing-fic`](invoicing-fic) | 8 | Italian e-invoicing with Fatture in Cloud: fiscal checks, idempotent issue, SDI send-and-monitor sub-tower with rejection loop, dunning, passive cycle, 10-year retention |
| [`ai-commercialista`](ai-commercialista) | 7 | Cited tax and accounting advice for Italian companies: source register with legal weight, law version by tax period, per-lever fan-out over 2026 incentives, citation checks with a second model, abuse-of-law labels, professional sign-off |

## Operations and team hub

Running Flow Tower for a team and measuring the models behind it: copy these to deploy or evaluate.

| Folder | Layers | Use it as a model for |
|---|---|---|
| [`command-center`](command-center) | 5 | Self-hosted hub as a tower: machines, transport, hub service, library, viewers; ready deploy files (systemd, compose, Caddy, config) |
| [`model-benchmark`](model-benchmark) | 8 | A method you can run: pick a model per role with real tasks, one runner for all candidates, deterministic judges then a blind rubric, repeat runs and variance; runnable scripts (`bench.mjs --dry-run` needs no key) |
| [`tower-optimizer`](tower-optimizer) | 6 | A method you can run on any tower: scripted inventory, best-practice rules (AUD01-AUD11), a pattern review against a written rubric, model fit per role, proposals approved one by one, a scripted before/after (`snapshot.mjs`, `compare.mjs`; real reports on dev-squad) |
| [`report-studio`](report-studio) | 8 | Professional PDF reports from your own sources: report types as plug-ins (security assessment, project status, postmortem, cost review, tower documentation), facts from code, cited drafts, blocking checks, page review; sample inputs and PDFs |
| [`tutorial-studio`](tutorial-studio) | 7 | A narrated video tutorial of a web app as a script: brief, outline, narration and browser actions per scene, voice first then a recording of a scratch instance, captions and chapters, a contact sheet for review, re-rendered when the UI changes; runnable with Argo (`npm run dry` needs no key); the sample is Flow Tower's own tutorial |
| [`devops-studio`](devops-studio) | 7 | A production-readiness review of a team's repos: scripted inventory and checks (DOP01-DOP42), a cartographer's system model, a panel of DevOps experts on every check they own, grounded and quoted citations, a situation judge and a reader test, drafts checked against the repos they deploy, a reference pipeline sub-tower for an API on MongoDB with sensitive data, draft files as a PR; runnable scripts, no dependencies, runs from a copy |
| [`docs-qa`](docs-qa) | 4 | Docs Q&A over this repo, dogfooded: just-in-time routing (CLAUDE.md table, doc headers) instead of embeddings, citation guard, and an eval loop whose failures are doc gaps; `root: ../..`, runnable scripts with a dry run |

## Flow Tower's own towers (dogfood)

Towers of Flow Tower itself (its hub, its releases, its voice commands, its docs bot), built with Flow Tower. They point at this repo's files with `root: ../..`, so they break once copied: read them, don't copy them.

| Folder | Layers | Use it as a model for |
|---|---|---|
| [`team-hub`](team-hub) | 7 | The team hub's architecture, dogfooded on this repo: senders, guard and tokens, ingest limits, identity cascade, SQLite history with rollups, config precedence; views: live tower, satellite list, Hub panel (Now, Machines, Alerts, Admin), alert webhook; privacy profiles planned (dashed) |
| [`release-auditor`](release-auditor) | 6 | Pre-release bug sweep, dogfooded on this repo: deterministic gates, Playwright sweep sub-tower, one finder per charter, adversarial verifier, test-first fixes; `root: ../..` so nodes open real repo files, scripts report live |
| [`voice-commands`](voice-commands) | 7 | A feature mapped with its design choices, dogfooded on this repo: the voice widget from microphone to command, the speech engines it weighed (Web Speech on-device and cloud, Whisper in the browser, OpenRouter: chosen), and the conversational agent that answers out loud with tower tools |

`docs-qa` (above) also runs on this repo by default; copied elsewhere, `DOCS_QA_ROOT` points it at a flow-tower clone.

## Beyond agents

Notes and playbooks: towers of knowledge, not of running systems.

| Folder | Layers | Use it as a model for |
|---|---|---|
| [`physics-notes`](physics-notes) | 4 | A method on top that routes to chapters below, formulas in descriptions, notes pages behind every node |
| [`history-notes`](history-notes) | 5 | Phases in time order, cause and effect across layers, people as a supporting layer |
| [`db-api-playbook`](db-api-playbook) | 6 | A playbook: decisions on top, one layer per phase, a request pipeline sub-tower with every early exit (401, 429, 412…) into one Problem Details output |

## Rules every example follows

- `node bin/flow-tower.js validate examples/<folder> --json` reports 0 errors and 0 warnings (`tests/examples.test.ts` enforces it, plus no git-ignored files).
- Real model ids and tool names only when verified; illustrative numbers (eval targets, budgets) are labelled as such in the README.
- No real secrets: credentials and keystores are placeholders.
