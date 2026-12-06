#!/usr/bin/env node
// Checks a report against the reader needs in report-template.md: its sections, the first page, and the
// Glossary. Three readers scored a real report 4 to 6 of 10 on exactly these points.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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

/** One line per gap between the report and the reader needs of the template; empty when it passes. */
export function readerGaps(report, template) {
  const lines = outsideFences(report);
  const present = new Set(lines);
  const gaps = [];

  for (const heading of outsideFences(template).filter((line) => /^###? /.test(line))) {
    if (!present.has(heading)) gaps.push(`missing section: ${heading}`);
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
  for (const m of text.matchAll(/\b([A-Z0-9]{2,})s?\b/g)) {
    const abbr = m[1].replace(/\d+$/, '');
    if ((abbr.match(/[A-Z]/g) ?? []).length < 2 || COMMON.includes(abbr)) continue;
    abbrs.add(abbr);
  }
  for (const abbr of [...abbrs].sort()) {
    if (!new RegExp(`\\b${abbr}\\b`).test(defined)) gaps.push(`glossary: ${abbr} is not defined`);
  }
  return gaps;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [report, flag, template] = process.argv.slice(2);
  if (process.argv.length !== 5 || flag !== '--template') {
    console.error('usage: check-reader.mjs <report.md> --template <report-template.md>');
    process.exit(2);
  }
  const gaps = readerGaps(readFileSync(report, 'utf8'), readFileSync(template, 'utf8'));
  for (const gap of gaps) console.log(gap);
  if (gaps.length === 0) {
    console.log('readable');
    process.exit(0);
  }
  console.log(`not readable: ${gaps.length} gaps`);
  process.exit(1);
}
