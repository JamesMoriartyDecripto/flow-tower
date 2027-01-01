#!/usr/bin/env node
// node tools/squad/decide.mjs: lists the review objections of an issue with no outcome, or records one outcome.
// Nothing recorded means unknown, never fixed: an objection stays in the list until a decision names it.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { issueOf, projectOf } from './ledger.mjs';
import { stripLine } from './runner-judge.mjs';
import { openStore } from './trace-store.mjs';
import { SOURCE, tracePath, tracingOn } from './trace.mjs';

const USAGE = 'usage: node tools/squad/decide.mjs --issue <n> [--repo <path>] | --finding <id> --outcome fixed|dropped|postponed --reason "<text>" [--commit <rev>] [--issue <n>] [--repo <path>]';
const OUTCOMES = ['fixed', 'dropped', 'postponed'];
const TEXT_MAX = 120;

function argOf(args, name) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

function git(repo, args) {
  try {
    return execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/** The findings of one issue that no decision names, in the order they were written. */
export function openObjections(events) {
  const decided = new Set(events.filter((e) => e.kind === 'decision').map((e) => e.name));
  return events.filter((e) => e.kind === 'finding' && !decided.has(e.id));
}

/**
 * The medium and low findings whose last decision is dropped, as { file, what, reason } in the order they were written.
 * Findings with the same file (without its line) and the same quote count once, the last one written.
 */
export function droppedObjections(events) {
  const decisions = new Map();
  for (const e of events) if (e.kind === 'decision') decisions.set(e.name, e);
  const picked = new Map();
  for (const f of events) {
    if (f.kind !== 'finding') continue;
    const decision = decisions.get(f.id);
    if (decision?.status !== 'dropped') continue;
    const severity = f.data?.severity;
    if (severity !== 'medium' && severity !== 'low') continue;
    const quote = f.data?.quote;
    const key = quote ? `${stripLine(f.name)}\u0000${quote}` : {};
    picked.delete(key);
    picked.set(key, { file: f.name, what: f.data.what, reason: decision.data?.reason });
  }
  return [...picked.values()];
}

const oneLine = (text) => (text == null ? '-' : String(text).replace(/\p{Cc}/gu, ' ').slice(0, TEXT_MAX));

function refuse(code, message) {
  console.error(message);
  process.exitCode = code;
}

async function main(args) {
  const repo = argOf(args, 'repo') ?? '.';
  const issue = issueOf(argOf(args, 'issue'), git(repo, ['rev-parse', '--abbrev-ref', 'HEAD']));
  if (!issue) return refuse(2, `no issue: pass --issue <n>, or run on a fix/<n>-… branch\n${USAGE}`);

  const finding = argOf(args, 'finding');
  const outcome = argOf(args, 'outcome');
  const reason = argOf(args, 'reason');
  const commit = argOf(args, 'commit');
  if (finding !== undefined) {
    if (!OUTCOMES.includes(outcome)) return refuse(2, `--outcome must be one of ${OUTCOMES.join(', ')}`);
    if (reason === undefined || reason.trim() === '') return refuse(2, '--reason must not be blank');
    if (outcome === 'fixed' && commit === undefined) return refuse(2, '--outcome fixed needs --commit <rev>');
  }
  const sha = commit === undefined ? null : git(repo, ['rev-parse', '--verify', '--quiet', `${commit}^{commit}`]);
  if (commit !== undefined && sha === null) return refuse(2, `git does not know --commit ${commit}`);

  if (!tracingOn(process.env)) {
    return refuse(1, 'tracing is off: set "tracing": true in config.json of the user folder to record objections');
  }
  let store;
  try {
    store = await openStore(tracePath(process.env));
  } catch (e) {
    return refuse(1, `cannot open the trace store: ${e.message}`);
  }
  try {
    const project = projectOf(repo);
    const events = store.events({ source: SOURCE, project, job: issue });
    if (finding === undefined) {
      const findings = events.filter((e) => e.kind === 'finding');
      if (findings.length === 0) return console.log(`no objections recorded for #${issue}`);
      const open = openObjections(events);
      for (const f of open) console.log(`${oneLine(f.id)}  ${oneLine(f.data?.severity)}  ${oneLine(f.name)}  ${oneLine(f.data?.what)}`);
      return console.log(`${open.length} of ${findings.length} objections have no outcome`);
    }
    if (!events.some((e) => e.kind === 'finding' && e.id === finding)) {
      return refuse(2, `no finding ${finding} for #${issue}`);
    }
    const now = Date.now();
    store.addEvent({ source: SOURCE, kind: 'decision', name: finding, status: outcome, started: now, ended: now, project, job: issue, data: { reason, commit: sha } });
    console.log(`${finding}: ${outcome}`);
  } finally {
    store.close();
  }
}

// Run directly, not imported: the realpath check means a symlinked path to this file still counts as the script.
const isMain = (() => {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (isMain) {
  main(process.argv.slice(2)).catch((e) => refuse(1, e.message));
}
