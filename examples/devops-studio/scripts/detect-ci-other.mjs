// CI facts from Travis, CircleCI, Jenkins, Bitbucket and Azure files. Line-based like detect-ci.mjs; nothing is run.
import { makeRun } from './detect-ci.mjs';

const SYSTEMS = {
  '.travis.yml': 'travis', '.circleci/config.yml': 'circleci', Jenkinsfile: 'jenkins',
  'bitbucket-pipelines.yml': 'bitbucket', 'azure-pipelines.yml': 'azure',
};
const SCRIPT_KEYS = /^(script|before_install|install|before_script|after_script|after_success|steps|commands)$/;
const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');
const indentOf = (l) => l.length - l.trimStart().length;

// Travis and CircleCI build pull requests by default; the others only when the file says so.
function triggersOf(system, text) {
  if (system === 'travis' || system === 'circleci') return ['pull_request'];
  if (system === 'bitbucket') return /^\s*pull-requests:/m.test(text) ? ['pull_request'] : [];
  // Azure builds pull requests by default; only `pr: none` or `pr: []` turns that off.
  if (system === 'azure') return /^pr:\s*(?:none|\[\s*\])\s*(?:#.*)?$/m.test(text) ? [] : ['pull_request'];
  return [];
}

// Command lines only; the text is classified by makeRun and never stored.
function commandsOf(system, lines) {
  const out = [];
  let listKey = '';
  let quote = ''; // closing quotes of an open Jenkins `sh '''` block
  lines.forEach((l, i) => {
    if (quote) {
      if (l.includes(quote)) quote = '';
      else if (l.trim()) out.push([l.trim(), i + 1]);
      return;
    }
    if (/^\s*#/.test(l)) return;
    if (system === 'jenkins') {
      const block = /\bsh\s*\(?\s*('''|""")/.exec(l);
      if (block) { quote = block[1]; return; }
      const m = /\bsh\s*\(?\s*(['"])(.*?)\1/.exec(l);
      if (m) out.push([m[2], i + 1]);
      return;
    }
    const k = /^(\s*)(?:-\s*)?(?:run|command|script):\s*(.*)$/.exec(l);
    if (k && /^[|>][+-]?\s*$/.test(k[2])) {
      for (let j = i + 1; j < lines.length && (lines[j].trim() === '' || indentOf(lines[j]) > k[1].length); j++) {
        if (lines[j].trim()) out.push([lines[j].trim(), j + 1]);
      }
    } else if (k && k[2].trim() && !k[2].trim().startsWith('#')) out.push([unquote(k[2]), i + 1]);
    // Bare `- ` items are commands only under a script-like key (not `services:` or `branches:`).
    else if (/^\s*[\w-]+:\s*$/.test(l)) listKey = l.trim().slice(0, -1);
    else if (SCRIPT_KEYS.test(listKey) && /^\s*-\s+(?![\w.-]+:\s*$)(?![\w.-]+:\s+\S)/.test(l)) out.push([unquote(l.replace(/^\s*-\s+/, '')), i + 1]);
  });
  return out;
}

function servicesOf(system, lines) {
  const out = [];
  lines.forEach((l, i) => {
    if (system === 'travis') {
      const m = /^services:\s*(.*)$/.exec(l);
      if (!m) return;
      if (m[1].startsWith('[')) m[1].slice(1, m[1].indexOf(']')).split(',').map(unquote).filter(Boolean).forEach((s) => out.push({ image: s, line: i + 1 }));
      for (let j = i + 1; !m[1] && j < lines.length && /^\s*-\s/.test(lines[j]); j++) out.push({ image: unquote(lines[j].replace(/^\s*-\s*/, '')), line: j + 1 });
    } else if (system === 'circleci') {
      // The first image under a docker: list is the job's own container; the rest are services.
      if (!/^\s*docker:\s*$/.test(l)) return;
      let first = true;
      const ind = indentOf(l);
      for (let j = i + 1; j < lines.length && (!lines[j].trim() || indentOf(lines[j]) > ind || (indentOf(lines[j]) === ind && /^\s*-\s/.test(lines[j]))); j++) {
        const m = /^\s*-\s*image:\s*(.+)$/.exec(lines[j]);
        if (!m) continue;
        if (!first) out.push({ image: unquote(m[1]), line: j + 1 });
        first = false;
      }
    }
  });
  return out;
}

export function parseOtherCi(relPath, text, read) {
  const system = SYSTEMS[relPath];
  if (!system) return null;
  const lines = text.split('\n');
  const run = makeRun(read);
  return {
    path: relPath, system, triggers: triggersOf(system, text), uses: [], permissions: null, idToken: false,
    environments: [], runs: commandsOf(system, lines).map(([cmd, line]) => run(cmd, line)),
    secrets: [], services: servicesOf(system, lines), gatedTo: null, untrustedCheckout: null,
  };
}
