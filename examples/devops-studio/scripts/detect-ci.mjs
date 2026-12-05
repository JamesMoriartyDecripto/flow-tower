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

// Command text can hold credentials, so each command is classified where it is parsed and only the kinds are kept.
export const RUN_KINDS = [
  { kind: 'test', re: /\bnpm\s+(?:test\b|run\s+(?:test|check)\S*)|\b(?:pnpm|yarn)\s+test\b|\bnode\s+--test\b|\b(?:pytest|vitest|jest)\b|\bpython3?\s+-m\s+pytest\b|\b(?:go|cargo|mvn|gradle)\s+test\b|\bbun test\b|\b(?:npx|bunx|pnpm exec|yarn) playwright test\b|\brspec\b|\brails test\b|\bbundle exec rake(?: test)?\b|\bmix test\b|\bdotnet test\b|\bphpunit\b|\bartisan test\b|\bgradlew (?:test|check|build)\b|\bmvn (?:verify|test|package)\b|\bmake (?:test|check)\b|\b(?:tox|nox)\b|\bjust test\b|\brake (?:test|spec)\b|\bbundle exec rspec\b/ },
  // `gradle test`, `./gradlew test` and `mvn test` are matched in the test pattern above.
  { kind: 'npm-install', re: /\bnpm\s+(?:install|i)\b(?!\s+(?:-g|--global)\b)/ },
  { kind: 'coverage', re: /coverage|--cov|\bc8\b|\bnyc\b/ },
  // A percentage gate: DOP09 asks for visibility, not a threshold.
  { kind: 'coverage-gate', re: /--fail-under|--cov-fail-under|fail_under|--check-coverage|coverageThreshold/ },
  { kind: 'audit', re: /npm audit|pnpm audit|yarn audit|osv-scanner|trivy|mix (?:hex|deps)\.audit|pip-audit|bundler? audit|govulncheck|cargo audit|dotnet list package --vulnerable|composer audit/ },
  { kind: 'sbom', re: /sbom|syft/i },
  { kind: 'sign', re: /cosign|attest/i },
  { kind: 'semgrep', re: /semgrep/i },
  { kind: 'iac-validate', re: /(terraform|tofu) (validate|plan)|tflint/ },
  { kind: 'index', re: /(?:(?:create|sync|ensure)[-_ ]?indexes?\b|db:index)/i },
  { kind: 'zap', re: /zap/i },
  { kind: 'load', re: /k6|gatling|locust/i },
];
// A command that calls a repo script is classified with that script's text (one level): wrappers hide the real command.
const SCRIPT_CALL = /(?:\b(?:bash|sh)\s+|(?:^|\s)\.\/)([\w./-]+)|(?:^|\s)([\w./-]+\.sh)\b/;
// Wrappers nest (CI -> tests-start.sh -> test.sh), so scripts are followed two levels deep, each file once.
const SCRIPT_DEPTH = 2;
function withScripts(text, read, seen, depth) {
  if (!read || depth === 0) return text;
  let all = text;
  for (const call of text.matchAll(new RegExp(SCRIPT_CALL, 'gm'))) {
    const rel = (call[1] ?? call[2]).replace(/^\.\//, '');
    // A path leaving the repo is never read.
    if (seen.has(rel) || rel.startsWith('/') || rel.split('/').includes('..')) continue;
    seen.add(rel);
    const script = read(rel);
    if (script) all += `\n${withScripts(script, read, seen, depth - 1)}`;
  }
  return all;
}
const INSTALL = /\b(?:(?:npm|pnpm|yarn|bun)\s+(?:install|i|add|ci)|pip3?\s+install|python3?\s+-m\s+pip\s+install|uv\s+(?:add|pip\s+install)|poetry\s+add)\b[^&;|\n]*/g;
export const makeRun = (read) => (text, line) => {
  const all = withScripts(text, read, new Set(), SCRIPT_DEPTH);
  // An install names a framework without running it, so it must not count as a test run.
  const noInstall = all.replace(INSTALL, '');
  return { line, kinds: RUN_KINDS.filter((k) => k.re.test(k.kind === 'test' ? noInstall : all)).map((k) => k.kind) };
};

// Repo scripts are read relative to the step's working-directory, else the job's `defaults.run` one.
function workDir(lines, i) {
  let s = i;
  while (s > 0 && !/^\s*-\s/.test(lines[s])) s--;
  const ind = indentOf(lines[s]);
  for (let j = s; j < lines.length && (j === s || blank(lines[j]) || indentOf(lines[j]) > ind); j++) {
    const m = /^\s*(?:-\s*)?working-directory:\s*(\S+)/.exec(lines[j]);
    if (m) return unquote(m[1]);
  }
  const d = lines.findLastIndex((l, n) => n < i && /^\s*working-directory:/.test(l) && /^\s*run:\s*$/.test(lines[n - 1] ?? '') && /^\s*defaults:\s*$/.test(lines[n - 2] ?? ''));
  return d < 0 ? null : unquote(lines[d].replace(/^\s*working-directory:/, ''));
}

function runs(lines, gitlab, read) {
  const out = [];
  lines.forEach((l, i) => {
    if (gitlab) return;
    const m = /^(\s*)(?:-\s*)?run:\s*(.*)$/.exec(l);
    if (!m) return;
    const wd = workDir(lines, i);
    const run = makeRun(wd && read ? (p) => read(`${wd.replace(/\/$/, '')}/${p}`) ?? read(p) : read);
    if (/^[|>][+-]?\s*$/.test(m[2])) {
      for (const j of block(lines, i, m[1].length + (/^\s*-/.test(l) ? 2 : 0))) out.push(run(lines[j], j + 1));
    } else if (m[2].trim()) out.push(run(unquote(m[2]), i + 1));
  });
  const run = makeRun(read);
  if (!gitlab) return out;
  lines.forEach((l, i) => {
    const m = /^(\s*)(?:before_|after_)?script:\s*(.*)$/.exec(l);
    if (!m) return;
    if (/^[|>][+-]?\s*$/.test(m[2])) {
      for (const j of block(lines, i, m[1].length)) out.push(run(lines[j], j + 1));
      return;
    }
    if (m[2].trim()) {
      out.push(run(unquote(m[2]), i + 1));
      return;
    }
    for (let j = i + 1; j < lines.length && (blank(lines[j]) || /^\s*-\s/.test(lines[j])); j++) {
      if (!blank(lines[j])) out.push(run(lines[j], j + 1));
    }
  });
  return out;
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

const COMPOSE_UP = /docker[ -]compose\b.*\bup\b/;

// Images listed under a `services:` key inside lines [from, to).
function declared(lines, gitlab, from, to) {
  const out = [];
  for (let i = from; i < to; i++) {
    const m = /^(\s*)services:\s*$/.exec(lines[i]);
    if (!m) continue;
    for (const j of block(lines, i, m[1].length)) {
      const k = /^\s*(?:-\s*)?image:\s*(.+)$/.exec(lines[j]) ?? (gitlab ? /^\s*-\s+(?:name:\s*)?([^\s:#][^#]*)$/.exec(lines[j]) : null);
      if (k) out.push({ image: unquote(k[1]), line: j + 1 });
    }
  }
  return out;
}

// Top-level keys that are settings, not jobs.
const GITLAB_KEYS = ['stages', 'variables', 'default', 'include', 'workflow', 'image', 'services', 'cache', 'before_script', 'after_script'];

// Each indent-0 `key:` line opens a section ending at the next indent-0 line; the non-job ones hold the shared services.
function gitlabSections(lines) {
  const starts = lines.flatMap((l, i) => (!blank(l) && indentOf(l) === 0 && /^[^\s#-][^:]*:/.test(l) ? [i] : []));
  const all = starts.map((s, n) => ({ start: s, end: starts[n + 1] ?? lines.length, key: lines[s].split(':')[0].trim() }));
  const isJob = (k) => !GITLAB_KEYS.includes(k) && !k.startsWith('.');
  return { js: all.filter((s) => isJob(s.key)), shared: all.filter((s) => !isJob(s.key) && GITLAB_KEYS.includes(s.key)) };
}

// A command starts compose directly, or through a package.json script or a repo script it calls (one level).
function startsCompose(text, read) {
  if (COMPOSE_UP.test(text)) return true;
  if (!read) return false;
  const npm = /\b(?:npm|pnpm|yarn)\s+(?:run\s+)?([\w:-]+)/.exec(text)?.[1];
  let script = null;
  try { script = npm ? JSON.parse(read('package.json') ?? '').scripts?.[npm] : null; } catch { /* no manifest */ }
  const call = SCRIPT_CALL.exec(text);
  const file = call ? read((call[1] ?? call[2]).replace(/^\.\//, '')) : null;
  return COMPOSE_UP.test(`${script ?? ''}\n${file ?? ''}`);
}

// A service counts only in a job that runs tests: a deploy job's compose is not the test database.
function jobServices(lines, js, jobRuns, read, gitlab = false, shared = []) {
  return js.flatMap((j) => {
    const mine = jobRuns.filter((r) => r.line - 1 > j.start && r.line - 1 < j.end);
    const test = mine.find((r) => r.kinds.includes('test'));
    if (!test) return [];
    const job = /^\s*([\w-]+)/.exec(lines[j.start])?.[1] ?? '';
    // `up -d db && npm test` on one line starts the service before the test, so the test's own line counts.
    const compose = mine.filter((r) => r.line <= test.line && startsCompose(lines[r.line - 1], read))
      .map((r) => ({ image: 'compose', line: r.line }));
    return [...compose, ...shared, ...declared(lines, gitlab, j.start, Math.min(j.end, lines.length))].map((s) => ({ ...s, job }));
  });
}

function uses(lines) {
  const out = [];
  lines.forEach((l, i) => {
    const m = /^\s*(?:-\s*)?uses:\s*([^\s#]+)/.exec(l);
    if (!m) return;
    const v = unquote(m[1]);
    if (v.startsWith('./') || v.startsWith('docker://')) return;
    const [action, ref = ''] = v.split('@');
    out.push({ action, ref, pinned: /^[0-9a-f]{40}$/i.test(ref), reusable: action.includes('/.github/workflows/'), line: i + 1 });
  });
  return out;
}

const secretsOf = (text) => [...new Set([...text.matchAll(/secrets\.([A-Za-z_]\w*)/g)].map((m) => m[1]))];

// A job-level `if: github.repository == 'o/r'` makes the workflow a no-op in a copy of the repo.
function gatedTo(lines) {
  const i = lines.findIndex((l) => /^jobs\s*:/.test(l));
  const body = i < 0 ? [] : block(lines, i, 0);
  if (!body.length) return null;
  const jobIndent = indentOf(lines[body[0]]);
  // Every job must carry the same gate: one gated publish job leaves the tests running in a copy.
  const starts = body.filter((j) => indentOf(lines[j]) === jobIndent);
  const gates = starts.map((s, n) => {
    const end = n + 1 < starts.length ? starts[n + 1] : Infinity;
    for (const j of body) {
      if (j <= s || j >= end || indentOf(lines[j]) !== jobIndent + 2) continue;
      const m = /^\s*if:\s*\S*?\s*github\.repository\s*(==|!=)\s*['"]([^'"]+)['"]/.exec(lines[j]);
      if (m) return m[1] === '==' ? m[2] : null;
    }
    return null;
  });
  return gates.length && gates.every((g) => g && g === gates[0]) ? gates[0] : null;
}

// A privileged trigger that checks out the PR head runs a fork's code with the repo's secrets.
function untrustedCheckout(lines, trig) {
  if (!trig.some((t) => t === 'pull_request_target' || t === 'workflow_run')) return null;
  const HEAD = /head_sha|head\.sha|head_ref|head\.ref|head_repository|pull_request\.head|refs\/pull\/|event\.pull_request\.number|event\.number/;
  const i = lines.findIndex((l, n) => {
    // gh pr checkout of a PR number fetches the fork's head without naming a head ref; the line may sit in a `run: |` block.
    if (/gh pr checkout/.test(l)) return true;
    if (/git (?:checkout|fetch)\b/.test(l)) return HEAD.test(l) || /\$|pull\/|FETCH_HEAD/.test(l);
    if (/^\s*(?:-\s*)?run:/.test(l)) return false;
    if (!/^\s*(?:-\s*)?(?:ref|repository):/.test(l) || !HEAD.test(l)) return false;
    // The ref counts only inside a step that uses actions/checkout.
    let s = n;
    while (s > 0 && !/^\s*-\s/.test(lines[s])) s--;
    const ind = indentOf(lines[s]);
    for (let j = s; j < lines.length && (j === s || blank(lines[j]) || indentOf(lines[j]) > ind); j++) {
      if (/uses:\s*['"]?actions\/checkout\b/.test(lines[j])) return true;
    }
    return false;
  });
  return i < 0 ? null : { line: i + 1 };
}

// Each job's runner label: the string, or the first of a list. An expression (matrix) is unknown: null.
function jobs(lines) {
  const i = lines.findIndex((l) => /^jobs\s*:/.test(l));
  const body = i < 0 ? [] : block(lines, i, 0);
  if (!body.length) return [];
  const jobIndent = indentOf(lines[body[0]]);
  const starts = body.filter((j) => indentOf(lines[j]) === jobIndent);
  return starts.map((s, n) => {
    const end = n + 1 < starts.length ? starts[n + 1] : Infinity;
    // The job's keys sit at whatever indent its first child has (2 or 4 spaces).
    const keyIndent = indentOf(lines[body.find((j) => j > s)] ?? '');
    const at = body.find((j) => j > s && j < end && indentOf(lines[j]) === keyIndent && /^\s*runs-on\s*:/.test(lines[j]));
    let v = at === undefined ? '' : lines[at].replace(/^\s*runs-on\s*:/, '').replace(/#.*/, '').trim();
    if (at !== undefined && !v) v = (/^\s*-\s*(.+)$/.exec(lines[body.find((j) => j > at && !blank(lines[j]))] ?? '')?.[1] ?? '').trim();
    if (v.startsWith('[')) v = v.slice(1).split(',')[0];
    v = unquote(v);
    return { start: s, end, runsOn: v && !v.includes('${{') && !v.startsWith('{') ? v : null };
  });
}

// A step with `continue-on-error: true` never blocks the job, so a check that needs it to block must skip it.
function softSteps(lines, run) {
  let s = run - 1;
  while (s > 0 && !(/^\s*-\s/.test(lines[s]) && indentOf(lines[s]) <= indentOf(lines[run - 1]))) s--;
  const ind = indentOf(lines[s]);
  for (let j = s; j < lines.length && (j === s || blank(lines[j]) || indentOf(lines[j]) > ind); j++) {
    if (/^\s*(?:-\s*)?continue-on-error:\s*true\b/.test(lines[j])) return true;
  }
  return false;
}

export function parseGithubWorkflow(relPath, text, read) {
  const lines = text.split('\n');
  const trig = triggers(lines);
  const js = jobs(lines);
  const jobRuns = runs(lines, false, read).map((r) => ({
    ...r, runsOn: js.find((j) => r.line - 1 > j.start && r.line - 1 < j.end)?.runsOn ?? null,
    ...(softSteps(lines, r.line) && { continueOnError: true }),
  }));
  return {
    path: relPath, system: 'github', triggers: trig, uses: uses(lines), permissions: permissions(lines),
    idToken: /^\s*id-token:\s*write\b/m.test(text), environments: environments(lines), runs: jobRuns,
    // `credentials_json:` is a stored cloud key whatever the secret is called; kept as a pseudo-name for DOP05.
    secrets: [...secretsOf(text), ...(/^\s*credentials_json\s*:/m.test(text) ? ['credentials_json'] : [])], services: jobServices(lines, js, jobRuns, read),
    gatedTo: gatedTo(lines), untrustedCheckout: untrustedCheckout(lines, trig),
    secretLines: Object.fromEntries([...secretsOf(text), 'credentials_json'].flatMap((s) => {
      const i = lines.findIndex((l) => new RegExp(s === 'credentials_json' ? '^\\s*credentials_json\\s*:' : `secrets\\.${s}\\b`).test(l));
      return i < 0 ? [] : [[s, i + 1]];
    })),
  };
}

export function parseGitlabCi(relPath, text, read) {
  const lines = text.split('\n');
  const { js, shared } = gitlabSections(lines);
  const jobRuns = runs(lines, true, read);
  // The key line itself (`services:` at top level, or under `default:`) is found by declared's own match.
  const everyJob = shared.flatMap((s) => declared(lines, true, s.start, s.end));
  return {
    path: relPath, system: 'gitlab', triggers: text.includes('merge_request_event') ? ['merge_request_event'] : [],
    uses: [], permissions: null, idToken: false, environments: environments(lines), runs: jobRuns,
    secrets: [], services: jobServices(lines, js, jobRuns, read, true, everyJob), gatedTo: null, untrustedCheckout: null,
  };
}
