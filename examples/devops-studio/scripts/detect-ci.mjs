// CI facts from GitHub and GitLab workflow text. Line-based on purpose: no YAML parser, nothing is run.
const indentOf = (l) => l.length - l.trimStart().length;
const blank = (l) => l.trim() === '' || l.trim().startsWith('#');
const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');

// Lines after index i that are indented deeper than `indent` (blank ones skipped).
function block(lines, i, indent) {
  const out = [];
  for (let j = i + 1; j < lines.length; j++) {
    if (blank(lines[j])) continue;
    if (indentOf(lines[j]) <= indent) break;
    out.push(j);
  }
  return out;
}

function triggers(lines) {
  const i = lines.findIndex((l) => /^on\s*:/.test(l));
  if (i < 0) return [];
  const rest = lines[i].replace(/^on\s*:/, '').replace(/#.*/, '').trim();
  if (rest.startsWith('[')) return rest.slice(1, rest.indexOf(']')).split(',').map(unquote).filter(Boolean);
  if (rest) return [unquote(rest)];
  const body = block(lines, i, 0);
  if (!body.length) return [];
  const first = indentOf(lines[body[0]]);
  return body.filter((j) => indentOf(lines[j]) === first)
    .map((j) => /^\s*(?:-\s*)?([\w-]+)/.exec(lines[j])?.[1]).filter(Boolean);
}

function permissions(lines) {
  if (lines.some((l) => /^permissions\s*:/.test(l))) return 'top';
  const i = lines.findIndex((l) => /^jobs\s*:/.test(l));
  if (i < 0) return 'none';
  const body = block(lines, i, 0);
  if (!body.length) return 'none';
  const jobIndent = indentOf(lines[body[0]]);
  const starts = body.filter((j) => indentOf(lines[j]) === jobIndent);
  const withPerm = starts.filter((s, n) => {
    const end = n + 1 < starts.length ? starts[n + 1] : Infinity;
    return body.some((j) => j > s && j < end && /^\s*permissions\s*:/.test(lines[j]));
  }).length;
  if (withPerm === 0) return 'none';
  return withPerm === starts.length ? 'jobs' : 'partial';
}

// A credential typed into a command must not reach facts.json; `$VAR` and `${{ }}` references stay.
export function redactCommand(text) {
  return text
    .replace(/(:\/\/)[^/\s:@]+:[^/\s@]+@/g, '$1***@')
    .replace(/\b(Bearer|Basic)\s+(?!\$)\S+/g, '$1 ***')
    // Quoted values may hold spaces, so they are masked whole before the bare-word rules.
    .replace(/\b(token|password|passwd|secret|apikey|api_key)=(["'])(?!\$)(?:(?!\2).)*\2/gi, '$1=***')
    .replace(/(\s(?:--(?:password|token)|-p)\s*)(["'])(?!\$)(?:(?!\2).)*\2/g, '$1***')
    .replace(/\b(token|password|passwd|secret|apikey|api_key)=(?!\$)[^\s"']+/gi, '$1=***')
    .replace(/(\s--(?:password|token)\s+)(?!\$)[^\s"']+/g, '$1***')
    .replace(/(\s-p)(?!\s|\$)[^\s"']+/g, '$1***')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '***')
    .replace(/[A-Za-z0-9+_=-]{32,}/g, '***');
}

function runs(lines, gitlab) {
  const out = [];
  lines.forEach((l, i) => {
    if (gitlab) return;
    const m = /^(\s*)(?:-\s*)?run:\s*(.*)$/.exec(l);
    if (!m) return;
    if (/^[|>][+-]?\s*$/.test(m[2])) {
      for (const j of block(lines, i, m[1].length + (/^\s*-/.test(l) ? 2 : 0))) out.push({ text: lines[j].trim(), line: j + 1 });
    } else if (m[2].trim()) out.push({ text: unquote(m[2]), line: i + 1 });
  });
  if (!gitlab) return out.map((r) => ({ ...r, text: redactCommand(r.text) }));
  lines.forEach((l, i) => {
    const m = /^(\s*)script:\s*$/.exec(l);
    if (!m) return;
    for (let j = i + 1; j < lines.length && (blank(lines[j]) || /^\s*-\s/.test(lines[j])); j++) {
      if (!blank(lines[j])) out.push({ text: unquote(lines[j].replace(/^\s*-\s+/, '')), line: j + 1 });
    }
  });
  return out.map((r) => ({ ...r, text: redactCommand(r.text) }));
}

function environments(lines) {
  const out = [];
  lines.forEach((l, i) => {
    const m = /^(\s*)(?:-\s*)?environment:\s*(.*)$/.exec(l);
    if (!m) return;
    const v = m[2].replace(/#.*/, '').trim();
    if (v && !v.startsWith('{')) return out.push({ name: unquote(v), line: i + 1 });
    for (const j of block(lines, i, m[1].length)) {
      const n = /^\s*name:\s*(.+)$/.exec(lines[j]);
      if (n) out.push({ name: unquote(n[1]), line: j + 1 });
    }
  });
  return out;
}

function services(lines, gitlab) {
  const out = [];
  lines.forEach((l, i) => {
    const m = /^(\s*)services:\s*$/.exec(l);
    if (!m) return;
    for (const j of block(lines, i, m[1].length)) {
      const k = /^\s*(?:-\s*)?image:\s*(.+)$/.exec(lines[j]) ?? (gitlab ? /^\s*-\s+(?:name:\s*)?([^\s:#][^#]*)$/.exec(lines[j]) : null);
      if (k) out.push({ image: unquote(k[1]), line: j + 1 });
    }
  });
  return out;
}

function uses(lines) {
  const out = [];
  lines.forEach((l, i) => {
    const m = /^\s*(?:-\s*)?uses:\s*([^\s#]+)/.exec(l);
    if (!m) return;
    const v = unquote(m[1]);
    if (v.startsWith('./') || v.startsWith('docker://')) return;
    const [action, ref = ''] = v.split('@');
    out.push({ action, ref, pinned: /^[0-9a-f]{40}$/i.test(ref), line: i + 1 });
  });
  return out;
}

const secretsOf = (text) => [...new Set([...text.matchAll(/secrets\.([A-Za-z_]\w*)/g)].map((m) => m[1]))];

export function parseGithubWorkflow(relPath, text) {
  const lines = text.split('\n');
  return {
    path: relPath, system: 'github', triggers: triggers(lines), uses: uses(lines), permissions: permissions(lines),
    idToken: /^\s*id-token:\s*write\b/m.test(text), environments: environments(lines), runs: runs(lines, false),
    secrets: secretsOf(text), services: services(lines, false),
  };
}

export function parseGitlabCi(relPath, text) {
  const lines = text.split('\n');
  return {
    path: relPath, system: 'gitlab', triggers: text.includes('merge_request_event') ? ['merge_request_event'] : [],
    uses: [], permissions: null, idToken: false, environments: environments(lines), runs: runs(lines, true),
    secrets: [], services: services(lines, true),
  };
}
