#!/usr/bin/env node
// Reads the team's own plan (issues, milestones, open PRs, roadmap files) into facts.json so the
// experts do not propose as new what is already tracked. GET only; titles and metadata, never
// bodies or comments: private text stays out of the run.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gh, safeName } from './repos.mjs';

/** One repo's entry from the raw API arrays; whitelists fields so no body can leak in. */
export function planFor(name, raw, roadmaps) {
  return {
    issues: raw.issues.filter((i) => !i.pull_request).map((i) => ({
      number: i.number, title: i.title, labels: (i.labels ?? []).map((l) => l.name),
      milestone: i.milestone?.title ?? null, updatedAt: i.updated_at,
    })),
    milestones: raw.milestones.map((m) => ({
      number: m.number, title: m.title, state: m.state, dueOn: m.due_on ?? null, open: m.open_issues, closed: m.closed_issues,
    })),
    pulls: raw.pulls.map((p) => ({ number: p.number, title: p.title, draft: Boolean(p.draft), updatedAt: p.updated_at })),
    roadmaps,
  };
}

function fixture(dir, name, kind) {
  const file = join(dir, `${name}.${kind}.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
}

/** Roadmap files named by their real names from the folder listing, so a case-insensitive disk lists each once. */
function roadmapsIn(root) {
  const listing = (dir) => (existsSync(dir) ? readdirSync(dir) : []);
  const rootFiles = listing(root).filter((f) => /^roadmap\.md$/i.test(f));
  const docFiles = listing(join(root, 'docs')).filter((f) => /^roadmap.*\.md$/i.test(f)).map((f) => `docs/${f}`);
  return [...rootFiles, ...docFiles];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const usage = () => { console.error('usage: plan.mjs --run <dir> [--from <fixtures dir>]'); process.exit(1); };
  // A flag given without a value must not fall back to live gh calls.
  const val = (flag) => {
    const i = args.indexOf(flag);
    if (i < 0) return undefined;
    const v = args[i + 1];
    if (v === undefined || v.startsWith('--')) usage();
    return v;
  };
  const runDir = val('--run');
  const from = val('--from');
  if (!runDir) usage();
  const factsFile = join(runDir, 'facts.json');
  if (!existsSync(factsFile)) { console.error('run inventory.mjs first'); process.exit(2); }
  const facts = JSON.parse(readFileSync(factsFile, 'utf8'));
  const scope = JSON.parse(readFileSync(join(runDir, 'scope.json'), 'utf8'));
  const repos = {};
  for (const r of scope.repos.filter((x) => x.status === 'cloned' && safeName(x.name))) {
    try {
      const raw = from
        ? { issues: fixture(from, r.name, 'issues'), milestones: fixture(from, r.name, 'milestones'), pulls: fixture(from, r.name, 'pulls') }
        : {
          issues: gh(`repos/${r.fullName}/issues?state=open&per_page=100`),
          milestones: gh(`repos/${r.fullName}/milestones?state=all&per_page=100`),
          pulls: gh(`repos/${r.fullName}/pulls?state=open&per_page=100`),
        };
      const e = planFor(r.name, raw, roadmapsIn(join(runDir, r.name)));
      repos[r.name] = e;
      console.log(`${r.name} issues ${e.issues.length} milestones ${e.milestones.filter((m) => m.state === 'open').length}/${e.milestones.length} PRs ${e.pulls.length} roadmaps ${e.roadmaps.length}`);
    } catch (err) {
      const msg = String(err.stderr || err.message).split('\n')[0];
      repos[r.name] = { error: msg };
      console.log(`${r.name} plan unavailable: ${msg}`);
    }
  }
  facts.plan = { fetchedAt: new Date().toISOString(), repos };
  writeFileSync(factsFile, JSON.stringify(facts, null, 2) + '\n');
}
