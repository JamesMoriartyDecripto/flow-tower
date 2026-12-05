# INC-POSTMORTEM · How do we learn from an incident so it does not happen again?

- **Area**: incidents
- **Owner**: observability
- **Related checks**: DOP31, DOP36, DOP30
- **Last checked**: 2026-12-04

## Short answer
Write a short, blameless postmortem for every incident that met an agreed trigger (users saw it, data was lost,
someone had to intervene, monitoring missed it), with one owner, a timeline, the impact in numbers, the
contributing causes and **two to five action items, each with an owner, a priority and a ticket**. Publish it
within a week and review it together. The tracking is the part that fails: Google's rule is that a
postmortem without follow-up action is indistinguishable from none. A solo developer keeps a dated markdown
file and one issue per action; a scaleup adds a review meeting, an approver and a deadline for priority
actions (Atlassian: 4 or 8 weeks); a regulated org adds the regulator's report and evidence.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · incident log | one markdown file per incident in the repo (`docs/incidents/YYYY-MM-DD-slug.md`): what happened, impact, fix, one or two follow-up issues | solo, tier 0-1 | 0 | the person who fixed it, 30-60 min | an hour |
| 2 · blameless template + triggers | written triggers, a template, a single owner, issues labelled `postmortem` with priority; draft within a few days, shared with the team | 2+ people, tier 1 | 0 | the owner + everyone involved | a day |
| 3 · review and tracking | review meeting (15-30 min) for SEV-1/2, an approver who agrees with the causes and actions, priority actions with a due date, a monthly report of open actions | tier 2, several teams | the incident platform's postmortem features, or the issue tracker | trained facilitators, an engineering manager as approver | weeks |
| 4 · learning programme | searchable postmortem archive, trend review across incidents (themes, repeated causes), incident reviews read beyond the team, "fix-it" time for themes | scaleup/enterprise with many incidents per month | analyst time | an incident-review owner | months |
| 5 · regulated | step 3-4 plus post-incident review required by the regulator, root causes documented, changes reported on request, breach register | `regulated` not `no` | audit time | compliance owner | months |

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 for anything that lost data or leaked a secret | the lesson is cheap to write and expensive to relearn |
| Tier 1 · first customers | 2 | written triggers stop "it was minor" from skipping the learning |
| Tier 2 · growth | 3 | many people, many changes: without review and tracking, actions rot |
| Tier 3 · enterprise or regulated | 4 + 5 | DORA asks for post-incident reviews after major incidents and documented root causes; GDPR asks to document every personal-data breach |
| `ops` = 0, solo | 1 | ten lines and an issue beat a template nobody fills |
| `data` = `personal`/`sensitive` | at least 2, with a breach-register entry when personal data was involved | GDPR Art. 33(5) |

## Move up when
- The same cause appears in two postmortems: step 3 (tracking) was missing or failed; give priority actions a due date.
- More than a few open postmortem actions are older than their due date for two months: report them monthly to whoever sets priorities.
- Several teams have incidents: a shared archive and a monthly cross-team review (step 4).
- A regulator or customer contract requires post-incident reports: step 5.

## Do not adopt when
- A postmortem for every alert: tie it to the trigger list; low-severity issues get a ticket.
- A heavy approval workflow for a team with few incidents: Atlassian notes approvals may be unnecessary for teams with fewer incidents or simpler infrastructure.
- "Root cause: human error" with "be more careful" as the action: it changes nothing. Ask why the system let the mistake through and fix that (Google: automation and process changes beat behaviour changes).
- Thirty action items: generally create only high-priority ones (PagerDuty); the rest is noise that hides the important ones.
- Naming people in the causes: it stops people from reporting the next incident.

## Minimum good setup
**Triggers** (Google SRE; decide them before the incident): user-visible downtime or degradation beyond a
threshold; any data loss; on-call intervention (rollback, rerouting); resolution time above a threshold; a
monitoring failure (found by a user, not an alert). PagerDuty and Atlassian require one for every SEV-1 and
SEV-2. Anyone may ask for one.

**Timing** (adapt): owner named by the IC at the end of the incident; review meeting within 3 calendar days for
SEV-1 and 5 business days for SEV-2 (PagerDuty); publish within a week (Google's good example was published
less than a week after the incident closed, the bad one about four months later).

**Template** (one page; `docs/incidents/TEMPLATE.md`):
```markdown
# 2026-11-12 · API errors after deploy · SEV-2
Owner: <role>  Status: draft | in review | reviewed | closed
## Summary          two sentences: what users saw, for how long
## Impact           users/requests affected, duration, data lost (numbers, estimates labelled)
## Timeline (UTC)   detection, declaration, mitigation, resolution; how it was detected
## Contributing causes and trigger   why the system allowed it; no names
## What went well / what was hard
## Where we got lucky
## Action items
| Action | Type (prevent/mitigate/detect) | Owner | Priority | Ticket | Due |
## Glossary and links   incident channel, dashboards, PRs
```
Action items need a verifiable end state ("add a CI check that rejects X"), never "improve" or "be careful".
Each user-affecting outage should get at least one high-priority item (Google).

**Questions that make it blameless** (Google, Atlassian): what did people know at the time, and why did it make
sense? What made the wrong action easy and the right one hard? Did a dependency breach its SLO, or did our
service fail inside it (then our resilience is the gap)?

Dangerous defaults: postmortems kept in a private chat (lost); postmortems that include user personal data
(strip it before sharing widely); action items in a document instead of the tracker.

## Automate
- Step 2: an issue template (`.github/ISSUE_TEMPLATE/postmortem.md` or a GitLab template) and a label; the incident tool creates the draft with the timeline from the channel.
- Step 3: a scheduled report of open `postmortem` actions past due (`gh issue list --label postmortem --state open`); reminders to owners.
- Step 4: tags for cause categories, so trends can be counted.
- Leave manual on purpose: the analysis and the review conversation; the decision which actions are priority.

## Where to look
- **In the repo**: `docs/incidents/**`, `docs/postmortems/**`, `postmortems/**`, `incidents/**`, `PIR*`, `*postmortem*.md`, `.github/ISSUE_TEMPLATE/*postmortem*`, `*incident*` issue templates; dates in file names (gaps show missing ones); CHANGELOG entries that mention incidents.
- **Outside the repo**: open issues labelled `postmortem` or `incident-action` and their age (`gh issue list --label postmortem --json createdAt,state`, read-only); incident list in the paging or incident tool (read-only API/MCP) compared with postmortems written; GDPR breach register owner when `data` is personal.

## Operate it
- **Postmortem never written**: the owner was not named at the end of the incident; make naming the owner the IC's closing step.
- **Actions rot**: no due dates or nobody reviews them; monthly report, priority actions with an agreed deadline.
- **Blame creeps in**: reviewers check wording; managers model the behaviour.
- **Same incident repeats**: search the archive at the start of each postmortem; link repeats.
- **Tool lock-in for postmortem history**: PagerDuty's in-product Postmortems feature reached end of life on 2026-10-31 (PagerDuty docs); keep postmortems as markdown or in the tracker so they outlive a tool change.

## Cost levers
- Steps 1-3 cost only time: about an hour to a day per postmortem (illustrative). The return is fewer repeats.
- Incident platforms bundle postmortem features into per-user plans; the issue tracker you already pay for does the tracking.
- The costly failure is writing postmortems and closing no actions: track closure rate, not count.

## Sources
- [Postmortem Culture: Learning from Failure](https://sre.google/sre-book/postmortem-culture/) · Google SRE book · triggers, blameless principles, review (read 2026-12-04)
- [Postmortem Culture](https://sre.google/workbook/postmortem-culture/) · Google SRE workbook · good vs bad postmortem, action item properties, single owner, publish fast (read 2026-12-04)
- [Postmortems](https://www.atlassian.com/incident-management/handbook/postmortems) · Atlassian handbook · required for severity 1-2, approvers, priority actions with 4 or 8 week SLO, approvals optional for small teams (read 2026-12-04)
- [Postmortem Process](https://docs.pagerduty.com/ops-guides/incident-response-guide/postmortem-process) · PagerDuty · required for SEV-1/2, meeting within 3 calendar / 5 business days, statuses, only high-priority tickets (read 2026-12-04)
- [Postmortem Best Practices](https://docs.pagerduty.com/ops-guides/postmortem-best-practices) · PagerDuty · guide and template; notes the end of life of the in-product Postmortems feature (read 2026-12-04)
- [SP 800-61 Rev. 3](https://csrc.nist.gov/pubs/sp/800/61/r3/final) · NIST, April 2025 · lessons learned shared as soon as identified, continuous improvement across CSF functions (read 2026-12-04)
- [DORA, Regulation (EU) 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj/eng) · EU · Art. 13(2) post-incident reviews after major incidents; Art. 17(2) root causes identified, documented and addressed (read 2026-12-04)
- [GDPR Art. 33](https://gdpr-info.eu/art-33-gdpr/) · unofficial consolidated text · document every personal-data breach (read 2026-12-04)
