#!/usr/bin/env node
// Checks a report against the reader needs in report-template.md: each template section is present and
// draws the diagram kinds the template gives it; the first page has no internal code and at most 30 lines;
// every abbreviation outside the common set is defined in the Glossary; every launch-plan row has a
// "Done when" cell; and the readers' scores (--readers) pass the bar. Three readers scored a real report
// 4 to 6 of 10 on exactly these points.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The three readers of reader.md; each writes <dir>/<reader>.md.
export const READERS = ['founder', 'cto', 'developer'];

// Abbreviations every reader of a DevOps report knows; a glossary line for each would be noise.
export const COMMON = ['API', 'URL', 'HTTP', 'HTTPS', 'JSON', 'YAML', 'SQL', 'CPU', 'RAM', 'OS', 'UI', 'ID', 'EUR', 'USD', 'UTC', 'PDF', 'CSV', 'AI', 'PR', 'CLI', 'IP', 'OK', 'TODO', 'README', 'CHANGELOG', 'CTO', 'CEO'];

// Internal codes mean nothing to a founder: roadmap, gate, check id, card and row references.
const INTERNAL = [/\bR-\d{2,}\b/g, /\bG\d+[a-z]?\b/g, /\bDOP\d+\b/g, /\b[A-Z]{2,}-[A-Z]{2,}[A-Z-]*\b/g, /\brows? \d+/gi];

// Lines outside ``` fences: a code block's "## " lines are not headings of the report.
function outsideFences(text) {
  let open = false;
  return text.split('\n').filter((line) => {
    if (line.trimStart().startsWith('```')) {
      open = !open;
      return false;
    }
    return !open;
  });
}

// The body of a "## " section, without its heading, up to the next "## " heading.
function section(lines, heading) {
  const start = lines.indexOf(heading);
  if (start === -1) return [];
  const end = lines.findIndex((line, i) => i > start && line.startsWith('## '));
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

// The lines under a heading, fences included, up to the next line starting with "#".
function block(lines, heading) {
  const start = lines.indexOf(heading);
  if (start === -1) return [];
  const end = lines.findIndex((line, i) => i > start && line.startsWith('#'));
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

// The diagram kind of each ```mermaid fence: the first word of its first line that is not a %% comment.
function diagramKinds(lines) {
  const kinds = [];
  let fence = null;
  let pending = false;
  for (const line of lines) {
    const t = line.trim();
    if (fence) {
      if (t.startsWith('```')) fence = null;
      else if (fence === 'mermaid' && pending && t !== '' && !t.startsWith('%%')) {
        kinds.push(t.split(/\s/)[0]);
        pending = false;
      }
    } else if (t.startsWith('```')) {
      fence = t === '```mermaid' ? 'mermaid' : 'other';
      pending = true;
    }
  }
  return kinds;
}

/** One line per gap between the report and the reader needs of the template; empty when it passes. */
export function readerGaps(report, template) {
  const lines = outsideFences(report);
  const present = new Set(lines);
  const gaps = [];

  for (const heading of outsideFences(template).filter((line) => /^###? /.test(line))) {
    if (!present.has(heading)) {
      gaps.push(`missing section: ${heading}`);
      continue;
    }
    // A diagram kind the template draws under a heading must be drawn there too; a table cannot stand in for it.
    const reportKinds = new Set(diagramKinds(block(report.split('\n'), heading)));
    for (const kind of new Set(diagramKinds(block(template.split('\n'), heading)))) {
      if (!reportKinds.has(kind)) gaps.push(`${heading}: no ${kind} diagram`);
    }
  }

  // Codes are collected in position order so the gaps read in the order the founder meets them.
  const page = section(lines, '## In one page');
  const pageText = page.join('\n');
  const hits = [];
  for (const re of INTERNAL) for (const m of pageText.matchAll(re)) hits.push({ at: m.index, token: m[0] });
  for (const m of pageText.matchAll(/`([^`]+)`/g)) hits.push({ at: m.index, token: m[1] });
  hits.sort((a, b) => a.at - b.at);
  for (const token of new Set(hits.map((h) => h.token))) gaps.push(`first page: internal code ${token}`);

  const pageLines = page.filter((line) => line.trim() !== '').length;
  if (pageLines > 30) gaps.push(`first page: ${pageLines} lines, at most 30`);

  // The Glossary is where abbreviations get defined, so its own text is not checked for them.
  let inGlossary = false;
  const prose = [];
  const glossary = [];
  for (const line of lines) {
    if (line.startsWith('## ')) inGlossary = line === '## Glossary';
    (inGlossary ? glossary : prose).push(line);
  }
  // Code spans and URLs hold identifiers and addresses, not abbreviations a reader must know.
  const text = prose.join('\n').replace(/`[^`]*`/g, ' ').replace(/https?:\S+/g, ' ');
  const defined = glossary.join('\n');

  const abbrs = new Set();
  // A card code such as SEC-SECRETS is one term, so its hyphenated parts are matched with it, not alone.
  for (const m of text.matchAll(/\b([A-Z0-9]{2,}(?:-[A-Z][A-Z0-9]*)*)s?\b/g)) {
    // Digits after a hyphen belong to a code like R-126, so trailing digits go only from a plain token.
    const abbr = m[1].includes('-') ? m[1] : m[1].replace(/\d+$/, '');
    if ((abbr.match(/[A-Z]/g) ?? []).length < 2 || COMMON.includes(abbr)) continue;
    abbrs.add(abbr);
  }
  for (const abbr of [...abbrs].sort()) {
    if (!new RegExp(`\\b${abbr}\\b`).test(defined)) gaps.push(`glossary: ${abbr} is not defined`);
  }

  // A launch-plan row without a "Done when" cell leaves the developer no way to know the row is finished.
  const plan = section(lines, '## Launch plan');
  // A table is a run of consecutive "|" lines; any other line ends it.
  const tables = [[]];
  for (const line of plan) {
    if (line.trimStart().startsWith('|')) tables.at(-1).push(line);
    else if (tables.at(-1).length > 0) tables.push([]);
  }
  const found = tables.filter((rows) => rows.length > 0);
  if (found.length === 0) gaps.push('launch plan: no table');
  for (const rows of found) {
    const [header, , ...body] = rows;
    const col = cells(header).indexOf('Done when');
    if (col === -1) {
      gaps.push('launch plan: a table has no "Done when" column');
      continue;
    }
    for (const row of body) {
      const rowCells = cells(row);
      // A row whose other cells are all empty labels a group of rows (e.g. Launch gate); it is not a step.
      if (rowCells.slice(1).every((cell) => cell === '')) continue;
      const value = rowCells[col] ?? '';
      if (['', '-', '—'].includes(value)) gaps.push(`launch plan row ${rowCells[0]}: no "Done when"`);
    }
  }
  return gaps;
}

// The cell texts of a Markdown table row, without the outer pipes.
function cells(row) {
  return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

// The score line closes each reader's file; a reader's pass bar is 8 of 10 with nothing wrong or unanswered.
const SCORE = /^Score:\s*(\d+)\s*\/\s*10\s*·\s*unclear:\s*(\d+)\s*·\s*wrong:\s*(\d+)\s*·\s*not answered:\s*(\d+)$/;

/** One object per reader in READERS order; the score is null when the text has no score line. */
export function readerScores(texts) {
  return READERS.map((reader) => {
    const last = (texts[reader] ?? '').split('\n').map((line) => line.trim()).filter((line) => line !== '').at(-1) ?? '';
    const m = last.match(SCORE);
    if (!m) return { reader, score: null, unclear: null, wrong: null, notAnswered: null, pass: false };
    const [score, unclear, wrong, notAnswered] = m.slice(1).map(Number);
    return { reader, score, unclear, wrong, notAnswered, pass: score >= 8 && wrong === 0 && notAnswered === 0 };
  });
}

// A reader whose file is missing reads as empty, so it scores no line and fails.
function scoreReaders(dir) {
  const texts = Object.fromEntries(READERS.map((reader) => [reader, existsSync(join(dir, `${reader}.md`)) ? readFileSync(join(dir, `${reader}.md`), 'utf8') : '']));
  return readerScores(texts);
}

function printReaders(scores) {
  for (const s of scores) {
    if (s.score === null) console.log(`reader ${s.reader}: no score line`);
    else console.log(`reader ${s.reader}: ${s.score}/10, wrong ${s.wrong}, not answered ${s.notAnswered}: ${s.pass ? 'passes' : 'below the bar'}`);
  }
}

const USAGE = 'usage: check-reader.mjs <report.md> --template <report-template.md> [--readers <dir>]\n       check-reader.mjs --readers <dir>';

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === '--readers' && args.length === 2) {
    const scores = scoreReaders(args[1]);
    printReaders(scores);
    if (scores.every((s) => s.pass)) {
      console.log('readable');
      process.exit(0);
    }
    process.exit(1);
  }
  // Flags follow the report in either order; each takes exactly one value.
  const [report, ...flags] = args;
  const opts = {};
  for (let i = 0; i < flags.length; i += 2) {
    if (!['--template', '--readers'].includes(flags[i]) || flags[i + 1] === undefined) {
      console.error(USAGE);
      process.exit(2);
    }
    opts[flags[i].slice(2)] = flags[i + 1];
  }
  if (!report || !opts.template) {
    console.error(USAGE);
    process.exit(2);
  }
  const gaps = readerGaps(readFileSync(report, 'utf8'), readFileSync(opts.template, 'utf8'));
  for (const gap of gaps) console.log(gap);
  // A reader below the bar counts as a gap, so the one verdict covers the report and its readers.
  let failing = 0;
  if (opts.readers) {
    const scores = scoreReaders(opts.readers);
    printReaders(scores);
    failing = scores.filter((s) => !s.pass).length;
  }
  const count = gaps.length + failing;
  if (count === 0) {
    console.log('readable');
    process.exit(0);
  }
  console.log(`not readable: ${count} gaps`);
  process.exit(1);
}
