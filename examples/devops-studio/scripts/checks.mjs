// Decides every check code can decide from facts.json; never runs anything from a target repo.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PREDICATES } from './checks-rules.mjs';

export function parseChecklist(md) {
  const rows = [];
  let area = '';
  let hasLevel = false;
  for (const line of md.split('\n')) {
    if (line.startsWith('## ')) area = line.slice(3).trim();
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells[0] === 'Id') hasLevel = cells.includes('Level');
    if (!hasLevel || !/^DOP\d\d$/.test(cells[0])) continue;
    const [id, title, level, decided, applies, owner, source] = cells;
    const appliesTo = applies.split(', ');
    rows.push({ id, title, level, decidedBy: decided.split(' ')[0], appliesTo, owner, source, area });
  }
  return rows;
}

function combine(statuses) {
  for (const s of ['fail', 'open', 'not-run', 'unavailable']) if (statuses.includes(s)) return s;
  return statuses.every((s) => s === 'n/a') ? 'n/a' : 'pass';
}

export function score(facts, checks) {
  const results = checks.map((c) => {
    const perRepo = {};
    const evidence = [];
    for (const repo of facts.repos) {
      let r;
      const applies = c.appliesTo.includes('all') || repo.roles.some((x) => c.appliesTo.includes(x));
      if (!applies) r = { status: 'n/a', evidence: [] };
      else if (c.decidedBy === 'expert' || !PREDICATES[c.id]) r = { status: 'open', evidence: [{ note: 'expert' }] };
      else r = PREDICATES[c.id](repo, facts.context);
      perRepo[repo.name] = r.status;
      for (const e of r.evidence) evidence.push({ repo: repo.name, ...e });
    }
    const { id, title, area, level, owner, decidedBy } = c;
    return { id, title, area, level, owner, decidedBy, status: combine(Object.values(perRepo)), perRepo, evidence };
  });
  const n = (s) => results.filter((c) => c.status === s).length;
  const scanners = {};
  for (const repo of facts.repos) {
    for (const [name, s] of Object.entries(repo.scanners ?? {})) {
      const e = (scanners[name] ??= { ran: 0, notRun: [] });
      if (s.ran) e.ran++;
      else e.notRun.push({ repo: repo.name, reason: s.reason });
    }
  }
  return {
    version: 2,
    generated: facts.generated,
    context: facts.context,
    commits: Object.fromEntries(facts.repos.map((r) => [r.name, r.commit ?? null])),
    checks: results,
    summary: { pass: n('pass'), fail: n('fail'), open: n('open'), na: n('n/a'), unavailable: n('unavailable'), notRun: n('not-run'), scanners },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  for (const f of ['--out', '--checklist']) {
    const v = args[args.indexOf(f) + 1];
    if (args.includes(f) && (!v || v.startsWith('--'))) {
      console.error(`usage: checks.mjs <facts.json> [--out scorecard.json] [--checklist <path>] (${f} needs a value)`);
      process.exit(1);
    }
  }
  const factsPath = args[0];
  if (!factsPath || factsPath.startsWith('--')) {
    console.error('usage: checks.mjs <facts.json> [--out scorecard.json] [--checklist <path>]');
    process.exit(1);
  }
  const here = dirname(fileURLToPath(import.meta.url));
  const md = readFileSync(opt('--checklist') ?? join(here, '..', 'checklist.md'), 'utf8');
  const card = score(JSON.parse(readFileSync(factsPath, 'utf8')), parseChecklist(md));
  const json = JSON.stringify(card, null, 2) + '\n';
  if (opt('--out')) writeFileSync(opt('--out'), json);
  else process.stdout.write(json);
  for (const [k, v] of Object.entries(card.summary)) if (k !== 'scanners') console.error(`${k}: ${v}`);
  for (const [name, s] of Object.entries(card.summary.scanners)) {
    if (s.notRun.length) console.error(`not run: ${name} in ${s.notRun.length} repos (${[...new Set(s.notRun.map((x) => x.reason))].join(', ')})`);
  }
}
