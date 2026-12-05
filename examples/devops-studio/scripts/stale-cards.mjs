#!/usr/bin/env node
// Lists decision cards whose sources were read long before the run date: agents' models
// know nothing newer than the cards, so an old price or plan would be advised as current.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DAY = 86400000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Milliseconds of a real YYYY-MM-DD date, or NaN (rejects 2026-02-31 and the literal YYYY-MM-DD). */
function parseDate(s) {
  const ms = DATE.test(s) ? Date.parse(`${s}T00:00:00Z`) : NaN;
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(s) ? ms : NaN;
}

/** Cards in dir whose oldest `(read YYYY-MM-DD)` is over `days` before `today`, oldest first. */
export function staleCards(dir, today, days) {
  const now = parseDate(today);
  if (Number.isNaN(now)) throw new Error(`today is not a YYYY-MM-DD date: ${today}`);
  if (!Number.isInteger(days) || days < 0) throw new Error(`days is not a non-negative integer: ${days}`);
  const stale = [];
  const undated = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort()) {
    const card = file.slice(0, -3);
    const dates = [...readFileSync(resolve(dir, file), 'utf8').matchAll(/\(read (\d{4}-\d{2}-\d{2})[);,]/g)]
      .map((m) => m[1]).filter((d) => !Number.isNaN(parseDate(d))).sort();
    if (dates.length === 0) { undated.push(card); continue; }
    const ageDays = Math.round((now - parseDate(dates[0])) / DAY);
    if (ageDays > days) stale.push({ card, oldest: dates[0], ageDays });
  }
  stale.sort((a, b) => a.oldest.localeCompare(b.oldest) || a.card.localeCompare(b.card));
  return { today, days, stale, undated };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  // A missing value or another option in its place is bad input, not a request for the default.
  let missing = false;
  const opt = (name) => {
    const i = args.indexOf(name);
    if (i < 0) return undefined;
    const v = args[i + 1];
    if (v === undefined || v.startsWith('--')) { missing = true; return undefined; }
    return v;
  };
  const today = opt('--today') ?? new Date().toISOString().slice(0, 10);
  const daysArg = opt('--days') ?? '90';
  const dir = opt('--cards') ?? resolve(dirname(fileURLToPath(import.meta.url)), '../cards');
  if (missing || Number.isNaN(parseDate(today)) || !/^\d+$/.test(daysArg)) {
    console.error('usage: stale-cards.mjs [--cards <dir>] [--today YYYY-MM-DD] [--days N]');
    process.exit(1);
  }
  console.log(JSON.stringify(staleCards(dir, today, Number(daysArg)), null, 2));
}
