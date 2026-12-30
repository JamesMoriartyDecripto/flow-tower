import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { droppedList, fixPaths, fixTasks, judgePrompt, numberFindings, parseJudgement } from './runner-judge.mjs';
import { SENSITIVE, controlEntry, isNotRegular, stop } from './runner-rules.mjs';
import { findingId } from './trace.mjs';

export const FIX_SENSITIVE = 'sensitive area in a fix round: a person must lead this issue';
const FILES_NOT_REGULAR = 'fix files must name regular files, not directories or links';
const REPEAT_RULE = 'Raise one of them again only with evidence the earlier one did not have, and say in why what is new.';

// The answer's text comes back with its parse, so the next request can hold it as the judge's own words. An empty said means
// no answer came back (the run failed or its text is empty), and nothing is added to the conversation then.
async function askJudge(deps, ids, req, path, n, mayOpen) {
  const r = await deps.role('lead-judge', req.prompt, path, n, { files: req.files, session: req.session, then: req.then });
  return r.ok && r.text ? { ...parseJudgement(r.text, ids, { mayOpen }), said: r.text } : { ok: false, said: '', error: 'the run failed' };
}

// Keep or drop for each numbered finding. The judge may leave a finding open and name up to 3 files that settle it: one more
// request in the same session then holds the answer and asks again with those files. A bad answer is asked for once more, then the issue stops.
async function judge(deps, findings, brief, dropped, path, n) {
  let ids = findings.map((f) => f.id);
  const req = { prompt: judgePrompt(findings, brief, dropped), files: fixPaths(findings), session: `judge-${n}-${randomUUID().slice(0, 8)}`, then: [] };
  const decided = { keep: [], drop: [], supporting: {} };
  let mayOpen = true;
  let refused = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const j = await askJudge(deps, ids, req, path, n, mayOpen);
    if (!j.said) continue;
    if (!j.ok) {
      // The retry names the refusal reason (scope limits, unsafe paths), so the judge does not repeat the same mistake.
      if (refused) break;
      refused = true;
      req.then.push({ said: j.said, ask: `Your last answer was refused: ${j.error}. Answer again with the json block.`, files: [] });
      continue;
    }
    decided.keep.push(...j.keep);
    decided.drop.push(...j.drop);
    Object.assign(decided.supporting, j.supporting);
    if (!j.open) return decided;
    ids = j.open;
    mayOpen = false;
    req.then.push({ said: j.said, ask: `You left these open: ${j.open.join(', ')}. The files you asked for follow. Answer with the json block for these ids only, with keep or drop only.`, files: j.read });
  }
  return stop('lead-judge gave no usable answer');
}

function recordedId(f, runs) {
  const run = runs?.[f.role];
  return run ? findingId(run, Number(f.id.slice(1))) : null;
}

// One decision per finding that has a recorded id. Each finding passed in carries the judge's reason.
function decisionsFor(findings, runs, outcome, commit = null) {
  return findings.flatMap((f) => {
    const finding = recordedId(f, runs);
    return finding ? [{ finding, outcome, reason: f.reason, commit }] : [];
  });
}

function droppedComment(drop, byId) {
  const lines = drop.map((d) => `- ${d.id} (\`${byId.get(d.id).file}\`): ${d.reason}`);
  return ['Lead judge dropped these review findings:', ...lines].join('\n');
}

async function runPendingFix(ctx, state) {
  const { deps, path, issue } = ctx;
  const { round, tasks, decisions } = state.pendingFix;
  const dir = await deps.writeTasks(path, issue.number, tasks);
  const commit = await ctx.runFix(dir, tasks);
  state.fixes = round;
  await deps.decide(path, issue, decisions.map((d) => ({ ...d, commit })));
  state.pendingFix = null;
  await deps.saveRun(issue.number, state);
}

export async function qualityRounds(ctx, state) {
  const { deps, run, path, issue, limits, evidence } = ctx;
  const n = issue.number;
  for (;;) {
    await run.guard();
    if (state.pendingFix) await runPendingFix(ctx, state);
    const brief = state.dropped.length
      ? [evidence, droppedList(state.dropped), REPEAT_RULE].join('\n\n')
      : evidence;
    const q = await deps.quality(path, issue, brief);
    if (!q.ok) stop(q.error ?? 'quality check failed');
    const findings = numberFindings(q.review, q.security);
    if (!findings.length) return;
    const byId = new Map(findings.map((f) => [f.id, f]));
    const j = await judge(deps, findings, evidence, state.dropped, path, n);
    for (const d of j.drop) state.dropped.push({ id: d.id, file: byId.get(d.id).file, what: byId.get(d.id).what, reason: d.reason });
    if (j.drop.length) {
      await run.gh.comment(n, droppedComment(j.drop, byId));
      await deps.saveRun(n, state);
    }
    const drops = j.drop.map((d) => ({ ...byId.get(d.id), reason: d.reason }));
    await deps.decide(path, issue, decisionsFor(drops, q.runs, 'dropped'));
    const keepReason = new Map(j.keep.map((k) => [k.id, k.reason]));
    const kept = findings.filter((f) => keepReason.has(f.id)).map((f) => ({ ...f, reason: keepReason.get(f.id) }));
    if (!kept.length) return;
    // Past the last round, a kept security finding stops the issue unless its severity is clearly low or medium. Severity
    // is model text, so anything else (High., missing, "critical (CVSS 9)") fails closed. Other kept findings are recorded
    // as open, so the verifier and the draft PR see them and a person reviews them there.
    if (state.fixes >= limits.fixRounds) {
      const blocking = kept.some((f) => f.role === 'security' && !/^(medium|low)$/i.test(String(f.severity ?? '').trim()));
      if (blocking) stop(`findings still open after ${limits.fixRounds} fix rounds`);
      for (const f of kept) {
        if (!state.open.some((o) => o.file === f.file && o.what === f.what)) state.open.push({ id: f.id, file: f.file, what: f.what });
      }
      await deps.decide(path, issue, decisionsFor(kept, q.runs, 'postponed'));
      return;
    }
    const round = state.fixes + 1;
    // The fix round edits files the plan never named, so the sensitive-area rule is checked on the kept findings too.
    // Only kept ids carry supporting files (parseJudgement drops the rest), and their names are checked like the
    // finding files, so an extra file named for a sensitive area stops the issue before any task is written.
    const supportingFiles = kept.flatMap((f) => j.supporting?.[f.id] ?? []);
    // Every path the Files line will name is checked on disk, finding files included: a directory would match every file
    // under it by prefix in files-check, and a link could lead outside the worktree. A missing path is allowed (it may be created).
    const filePaths = fixPaths(kept, [...new Set(supportingFiles)]);
    if (filePaths.some((p) => isNotRegular(join(path, p)))) stop(FILES_NOT_REGULAR);
    const keptText = [...kept.flatMap((f) => [f.file, f.what, f.why, f.fix, f.reason]), ...supportingFiles].join('\n');
    if (SENSITIVE.test(keptText) || filePaths.some(controlEntry)) stop(FIX_SENSITIVE);
    // A finding whose files are all outside the repository leaves nothing to fix in place, so the issue stops.
    const fixes = fixTasks(kept, { issue: n, round, supporting: j.supporting, rules: limits.rules });
    if (!fixes) stop('kept findings name no safe file inside the repository');
    // Only a finding inside the repository reaches the coder (fixTask leaves the others out), so only those count as fixed.
    const inRepo = kept.filter((f) => fixPaths([f]).length > 0);
    state.pendingFix = { round, tasks: fixes, decisions: decisionsFor(inRepo, q.runs, 'fixed') };
    await deps.saveRun(n, state);
    await runPendingFix(ctx, state);
  }
}
