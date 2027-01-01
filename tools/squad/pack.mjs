// Packs a review task file for --oneshot and --batch reviews (#169): those runs have no tools, so the file
// must carry the role's instructions, the brief, the answer format, the diff and the files that matter.
// node tools/squad/pack.mjs --role reviewer|security|lead-judge --issue <n> [--base origin/main] [--repo <path>] [--files a,b] [--paths a,b] [--context] [--brief <file>] [--max-kb 800] [--files-only] [--decided]
// Prints the task on stdout. A warning on stderr says when the output was trimmed to fit --max-kb.
// --decided (reviewer, security) adds the findings this issue already dropped, from the trace store (#593).
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { argv, exit, stderr, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.mjs';
import { droppedObjections } from './decide.mjs';
import { realRelIfAllowed, relPosix } from './guard.mjs';
import { projectOf } from './ledger.mjs';
import { localImports } from './pack-context.mjs';
import { REPEAT_RULE, droppedList } from './runner-judge.mjs';
import { openStore } from './trace-store.mjs';
import { SOURCE, tracePath, tracingOn } from './trace.mjs';

const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i > 0 ? argv[i + 1] : d; };
const USAGE = 'usage: node tools/squad/pack.mjs --role reviewer|security|lead-judge --issue <n> [--base origin/main] [--repo <path>] [--files a,b] [--paths a,b] [--context] [--brief <file>] [--max-kb 800] [--files-only] [--decided]';
if (argv.includes('--help')) { stdout.write(`${USAGE}\n`); exit(0); }

const role = arg('role');
const issue = arg('issue');
// The issue goes into the title and the gh call: digits only, so nothing else can ride along (#169 review).
const judge = role === 'lead-judge';
if (!['reviewer', 'security', 'lead-judge'].includes(role) || !/^\d+$/.test(String(issue ?? ''))) { stderr.write(`${USAGE}\n`); exit(1); }
if (judge && arg('brief') === undefined) { stderr.write(`${USAGE}\n`); exit(1); }
const filesOnly = argv.includes('--files-only');
if (filesOnly && !judge) { stderr.write(`${USAGE}\n`); exit(1); }
const decidedFlag = argv.includes('--decided');
if (decidedFlag && judge) { stderr.write(`${USAGE}\n`); exit(1); }
const context = argv.includes('--context');
const maxKb = Number(arg('max-kb', '800'));
if (!Number.isFinite(maxKb) || maxKb <= 0) { stderr.write(`${USAGE}\n`); exit(1); }
const REPO = resolve(arg('repo') ?? execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim());
// The repo's own settings: the base to diff against and the folders to review come from its squad.json (#265).
let config;
try { config = loadConfig(REPO); } catch (e) { stderr.write(`${e.message}\n`); exit(1); }
const base = arg('base', config.base);
// A base is a revision, never an option: one starting with '-' would be read by git as a flag.
if (String(base).startsWith('-')) { stderr.write(`base must be a revision, not an option: ${base}\n`); exit(1); }
// The base must name a commit in this repo; --verify --quiet makes a bad one a plain failure, not a git error text.
try {
  execFileSync('git', ['rev-parse', '--verify', '--quiet', `${base}^{commit}`], { cwd: REPO, encoding: 'utf8', stdio: 'ignore' });
} catch {
  stderr.write(`base is not a commit: ${base}\n`);
  exit(1);
}

// Same idea as run.mjs: never hand over env files, keys, npm/ssh config, git internals or the user's tower folder.
const SECRET = /(^|\/)(\.env[^/]*|.*\.(key|pem|p12|pfx|crt)|id_rsa[^/]*|\.npmrc|\.git|node_modules|\.ssh|\.config\/flow-tower)(\/|$)/i;
const inRepo = (p) => {
  const abs = resolve(REPO, p);
  const rel = relPosix(REPO, abs);
  if (!rel || rel.startsWith('..') || SECRET.test(rel)) throw new Error(`path not allowed: ${p}`);
  // readFileSync follows symlinks: a link inside the repo must not lead to a file outside it (guard.mjs).
  const real = realRelIfAllowed({ repo: REPO, abs, secret: SECRET, writable: /^/ });
  if (real === null) throw new Error(`path not allowed: ${p}`);
  // Read the checked real path, not the name: a symlink swapped in after the check must not be followed (gate.mjs readInRepo).
  return { abs: resolve(realpathSync(REPO), real), rel };
};

const FOCUS = {
  reviewer: [
    'Focus: correctness bugs, missed edge cases, races, behaviour that contradicts the brief,',
    `files over ~${config.style.maxFileLines} lines, and unneeded complexity: code or checks the brief does not ask for,`,
    'a second copy of an existing mechanism, a solution bigger than the task. Judge every comment the change adds or edits against the comment rule of the style rules: one outside the kinds it keeps is a finding (low, or medium when it explains our own code instead of reshaping it) that names the symbol to rename, extract or type. Any lint or type suppression the change adds is a medium finding. Do not comment on formatting.',
    'Give a severity per finding (critical, high, medium, low): low for a note that should not block the merge.',
  ],
  security: [
    'Focus: who can mint or use a credential; header spoofing; path traversal and symlinks;',
    'secrets leaving the machine; one sender touching another\'s data; body and file-count DoS;',
    'tokens in logs; CSRF. Give a severity per finding (critical, high, medium, low).',
    'Before proposing a new check, name the existing guard that could cover the case; if one covers it, it is not a finding.',
  ],
};
// The quote lets a script check each finding against the real file, so a line the model made up is caught.
const FORMAT = [
  'Answer with JSON only, no prose around it:',
  // Every role gives a severity, so one gate rule (block on critical and high) covers both passes.
  '{"verdict":"approve"|"changes","findings":[{"severity":"critical|high|medium|low", '
    + '"file":"path:line","quote":"...","what":"...","why":"...","fix":"..."}]}',
  'verdict is "changes" when at least one finding is critical or high, and "approve" otherwise, even when there are medium or low findings: the merge gate blocks on critical and high findings and refuses a "changes" verdict without one, and the lead reads every finding either way.',
  'why starts with the proof: the input or the sequence of steps that goes wrong, and the lines that show it. Without a proof it is not a finding.',
  'When the proof depends on code this task does not show, why says so with "Not shown:" and the file or symbol to read.',
  'Report only what this change introduces, or makes reachable or worse. A defect the base already has is not a finding.',
  'quote is the exact text of that line as shown in the diff or the files below, copied character by character, without the line number and without the leading + or - of a diff line. A finding whose quote is not at that line is listed as unverified, and an unverified critical, high or unknown-severity finding still blocks the merge, so never paraphrase it and never cite a line you were not shown.',
];

const git = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8', maxBuffer: 50e6 });
// Diff against the merge base, not the base tip: when the base moved on after the branch started, its later
// changes would show as reverted by this PR (#452). merge-base exits 1 when the two share no commit.
let mergeBase;
try {
  mergeBase = git('merge-base', base, 'HEAD').trim();
} catch (e) {
  // Both a missing common commit and a shallow clone or unfetched base exit 1; only git's stderr tells them apart.
  const why = String(e.stderr ?? '').trim();
  stderr.write(e.status === 1 && why === ''
    ? `base has no common commit with HEAD: ${base}\n`
    : `git merge-base ${base} HEAD failed: ${why}\n`);
  exit(1);
}

// The brief is --brief text, else the issue body; a failed gh call is said out loud, not hidden.
function brief() {
  const file = arg('brief');
  if (file) {
    if (!existsSync(file)) { stderr.write(`brief not found: ${file}\n`); exit(1); }
    return readFileSync(file, 'utf8').trim();
  }
  try {
    const j = JSON.parse(execFileSync('gh', ['issue', 'view', issue, '--json', 'title,body'], { cwd: REPO, encoding: 'utf8' }));
    return `${j.title}\n\n${j.body ?? ''}`.trim();
  } catch {
    return 'No brief was found (gh failed or is not logged in); the reviewer has only the diff and files below.';
  }
}

// cat -n style: right-aligned line number, a tab, then the line.
const numbered = (text) => text.replace(/\n$/, '').split('\n')
  .map((l, i) => `${String(i + 1).padStart(6)}\t${l}`).join('\n');

function fileBlocks(list) {
  return list.map((p) => {
    const { abs, rel } = inRepo(p);
    const body = readFileSync(abs, 'utf8');
    return `### ${rel}\n\n\`\`\`\n${numbered(body)}\n\`\`\`\n`;
  });
}

function contextFile(p) {
  try {
    if (!lstatSync(join(REPO, p)).isFile()) return null;
    const { abs, rel } = inRepo(p);
    const text = readFileSync(abs, 'utf8');
    return text.includes('\0') ? null : { rel, text };
  } catch {
    return null;
  }
}

function contextPaths(requested, changed) {
  const tracked = new Set(git('ls-files', '-z').split('\0'));
  const named = [...new Set(requested.map((p) => inRepo(p).rel))];
  const seen = new Set(named);
  const take = (paths) => {
    const picked = [];
    for (const p of paths) {
      if (seen.has(p)) continue;
      const f = contextFile(p);
      if (f === null) continue;
      seen.add(p);
      picked.push(f);
    }
    return picked.sort((a, b) => Buffer.byteLength(a.text) - Buffer.byteLength(b.text));
  };
  const changedFiles = take(changed);
  const imported = take(changedFiles.flatMap((f) => localImports(f.rel, f.text, tracked)));
  return [...named, ...changedFiles.map((f) => f.rel), ...imported.map((f) => f.rel)];
}

// The commit this task was packed from: the merge gate compares it with the pull request head, so a rerun of an
// old task after a new commit cannot pass as a fresh review of the new code (its output file is newer, its code is not).
// The diff is taken from the working tree, so a dirty tree would be reviewed under a commit that does not hold its edits:
// the Reviewed commit line is left out then, and the merge gate refuses a review that has no such line.
const dirty = git('status', '--porcelain', '--untracked-files=no').trim() !== '';
if (dirty) stderr.write('pack: uncommitted changes, so no Reviewed commit line (the merge gate will not accept this review)\n');
// The merge base is always named, dirty or not: it says what the diff is taken against.
const reviewedLines = [
  ...(dirty ? [] : [`Reviewed commit: ${git('rev-parse', 'HEAD').trim()}`]),
  `Merge base: ${mergeBase}`,
  '',
];

// The dropped objections of this issue in this project. The store is read only when its file exists: it is never created here.
async function droppedFromStore() {
  if (!tracingOn(process.env)) return { reason: 'tracing is off' };
  const path = tracePath(process.env);
  if (!existsSync(path)) return { reason: 'no store file' };
  let store;
  try {
    store = await openStore(path);
  } catch (e) {
    return { reason: `the store does not open: ${String(e.message).replace(/\s*\r?\n\s*/g, ' ')}` };
  }
  try {
    return { list: droppedObjections(store.events({ source: SOURCE, project: projectOf(REPO), job: issue })) };
  } finally {
    store.close();
  }
}

async function decidedSection() {
  const { list, reason } = await droppedFromStore();
  if (!list?.length) {
    stderr.write(`pack: no list of dropped objections (${reason ?? 'nothing dropped'})\n`);
    return [];
  }
  return ['## Already decided', '', droppedList(list), '', REPEAT_RULE, ''];
}

const decidedPart = decidedFlag ? await decidedSection() : [];
const head = judge ? `${brief()}\n` : [
  `# ${issue} ${role} review`,
  '',
  ...reviewedLines,
  'Rules: read-only review. You have no tools; answer only from what follows. Do not invent files or lines that are not shown.',
  '',
  ...FOCUS[role],
  '',
  '## Brief',
  '',
  brief(),
  '',
  ...decidedPart,
  '## Answer format',
  '',
  ...FORMAT,
  '',
].join('\n');

// Tests are left out on purpose: they are large, so the diff covers the review folders only (config.review).
// --paths (#249) replaces those folders, so a change under examples/ can be reviewed too. Each path gets the same
// inRepo check as --files; a leading '-' is refused before it reaches git, where it would read as an option.
const pathsArg = argv.includes('--paths') ? arg('paths') : undefined;
if (argv.includes('--paths') && pathsArg === undefined) { stderr.write(`${USAGE}\n`); exit(1); }
const wholeChange = (context || judge) && pathsArg === undefined;
const reviewPaths = pathsArg === undefined
  ? (wholeChange ? [] : config.review)
  : pathsArg.split(',').map((s) => s.trim()).filter(Boolean);
if (pathsArg !== undefined && reviewPaths.length === 0) { stderr.write(`${USAGE}\n`); exit(1); }
if (pathsArg !== undefined) {
  for (const p of reviewPaths) {
    if (p.startsWith('-')) { stderr.write(`path not allowed: ${p}\n`); exit(1); }
    try { inRepo(p); } catch { stderr.write(`path not allowed: ${p}\n`); exit(1); }
  }
}
// Paths were checked as written, so git must read them as written: --literal-pathspecs stops a glob or a magic
// prefix from widening the diff. The file list comes first so SECRET files can be dropped before the diff is built,
// since a folder in --paths or squad.json would otherwise pull a tracked key or env file into the task.
// -z keeps names raw (no C-quoting that would hide a '.pem' suffix), and -M with --name-status lists a rename as
// old + new, so both sides are checked: a key renamed to a plain name must not ride along under its new name.
const entries = [];
if (wholeChange || reviewPaths.length) {
  const scope = reviewPaths.length ? ['--', ...reviewPaths] : [];
  const tokens = git('--literal-pathspecs', 'diff', '-z', '-M', '--name-status', mergeBase, ...scope).split('\0');
  for (let i = 0; i < tokens.length && tokens[i] !== ''; ) {
    const n = /^[RC]/.test(tokens[i]) ? 2 : 1;
    entries.push({ paths: tokens.slice(i + 1, i + 1 + n) });
    i += 1 + n;
  }
}
const kept = [];
for (const { paths } of entries) {
  if (paths.some((p) => SECRET.test(p))) {
    for (const p of paths) stderr.write(`left out of the diff: ${p}\n`);
    continue;
  }
  kept.push(...paths);
}
const diffRaw = !filesOnly && kept.length ? git('--literal-pathspecs', 'diff', '--no-color', '--no-ext-diff', '--no-textconv', '--no-relative', '--src-prefix=a/', '--dst-prefix=b/', mergeBase, '--', ...kept) : '';
// (the -- above keeps the paths from being read as options; mergeBase is a sha from git itself)
const testsNote = pathsArg === undefined && !context && !judge ? 'Tests are not included ' : '';
const scopeText = wholeChange ? '(the whole change)' : reviewPaths.join(' ');
const diffHead = filesOnly ? '' : `## Diff\n\n${testsNote}(git diff ${mergeBase.slice(0, 12)} (merge base of ${base} and HEAD) -- ${scopeText}).\n\n\`\`\`diff\n`;
const diffTail = filesOnly ? '' : '\n```\n';

const requested = arg('files') ? arg('files').split(',').map((s) => s.trim()).filter(Boolean) : [];
const files = context && !judge ? contextPaths(requested, kept) : requested;
const blocks = fileBlocks(files);
const order = blocks.map((_, i) => i);
const filesPart = (chosen, left) => {
  if (blocks.length === 0) return '';
  const note = left.length ? `\nLeft out to fit --max-kb: ${left.map((i) => files[i]).join(', ')}\n` : '';
  return `\n## Files\n\n${chosen.map((i) => blocks[i]).join('\n')}${note}`;
};

const limit = Math.floor(maxKb * 1024);
const bytes = (s) => Buffer.byteLength(s, 'utf8');
const fixed = bytes(head) + bytes(diffHead) + bytes(diffTail);
const withDiff = fixed + bytes(diffRaw);

const wholeDiff = head + diffHead + diffRaw + diffTail;
const everyNameLeftOut = bytes(filesPart([], order));
const pickFiles = (room) => {
  const chosen = [];
  let used = 0;
  for (const i of order) {
    const size = bytes(blocks[i]) + 1;
    if (size <= room - used) {
      chosen.push(i);
      used += size;
    }
  }
  return chosen;
};
// Cut the diff at the byte budget; the marker says how much was left out.
const cutOut = (room, tail) => {
  const budget = room - bytes(`\n[… cut 999999 KB]\n`);
  let kept = diffRaw;
  while (bytes(kept) > budget && kept.length > 0) kept = kept.slice(0, Math.max(0, kept.length - Math.max(1, Math.ceil((bytes(kept) - budget) / 4))));
  const cutKb = Math.ceil((bytes(diffRaw) - bytes(kept)) / 1024);
  return head + diffHead + kept + `\n[… cut ${cutKb} KB]\n` + diffTail + tail;
};
let out;
let warned = false;
if (withDiff + bytes(filesPart(order, [])) <= limit) {
  out = wholeDiff + filesPart(order, []);
} else if (judge && !filesOnly) {
  const chosen = pickFiles(limit / 2 - everyNameLeftOut);
  const left = order.filter((i) => !chosen.includes(i));
  const filesText = filesPart(chosen, left);
  const diffRoom = limit - fixed - bytes(filesText);
  warned = true;
  out = bytes(diffRaw) <= diffRoom ? wholeDiff + filesText : cutOut(diffRoom, filesText);
} else if (withDiff + everyNameLeftOut <= limit) {
  const chosen = pickFiles(limit - withDiff - everyNameLeftOut);
  const left = order.filter((i) => !chosen.includes(i));
  warned = left.length > 0;
  out = wholeDiff + filesPart(chosen, left);
} else if (withDiff <= limit) {
  warned = true;
  out = wholeDiff;
} else {
  warned = true;
  out = cutOut(limit - fixed, '');
}

if (warned) stderr.write(`pack: output over ${maxKb} KB; trimmed to fit (see the markers in the task)\n`);
stdout.write(out);
