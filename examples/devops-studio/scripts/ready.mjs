#!/usr/bin/env node
// The gate before the experts: lists what facts.json lacks, so a run does not plan days for
// advisories the lockfile already passed because osv-scanner never ran.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Keys are the names scanners.mjs stores results under; values are the names the user installs.
const SCANNER_NAMES = { osv: 'osv-scanner', gitleaks: 'gitleaks' };

// A scanner that did not run leaves no evidence either way, so it is a gap, not a pass.
function notRun(repo, key) {
  const r = repo.scanners?.[key];
  return r?.ran === true ? [] : [`${repo.name}: ${SCANNER_NAMES[key]} did not run (${r?.reason ?? 'absent'})`];
}

/** One line per gap in facts; an empty array means the experts can run. */
export function missing(facts) {
  const gaps = facts.plan ? [] : ['no team plan: run plan.mjs'];
  for (const repo of facts.repos) {
    if (!repo.scanners || Object.keys(repo.scanners).length === 0) gaps.push(`${repo.name}: no scanner results`);
    if (repo.manifests.some((m) => m.lockfile !== null)) gaps.push(...notRun(repo, 'osv'));
    gaps.push(...notRun(repo, 'gitleaks'));
  }
  return gaps;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const allow = args.includes('--allow');
  const file = args.find((a) => a !== '--allow');
  let facts;
  try {
    facts = file ? JSON.parse(readFileSync(file, 'utf8')) : null;
  } catch {
    facts = null;
  }
  if (!facts) {
    console.error('usage: ready.mjs <facts.json> [--allow]');
    process.exit(2);
  }
  const gaps = missing(facts);
  if (gaps.length === 0) {
    console.log('ready');
    process.exit(0);
  }
  for (const gap of gaps) console.log(gap);
  if (allow) {
    console.log('allowed: record these in "About this review"');
    process.exit(0);
  }
  process.exit(1);
}
