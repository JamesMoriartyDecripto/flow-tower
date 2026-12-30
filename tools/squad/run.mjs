// Dev-squad runner for non-Claude models through OpenRouter (session tooling, kept in the repo, #113).
// node tools/squad/run.mjs --model <id> --role <role from roles.mjs> --node <tower node> --task <file> [--steps 40] [--issue <n>] [--repo <path>] [--oneshot|--batch|--loop]
// Reviewer and security answer in one request with no tools by default (oneshot.mjs, #169, #322); --loop keeps the tool loop.
// --batch sends that request through the OpenRouter Batch API (about half price, hours of wait).
// The key is loaded from the user's key file into this process only; it is never printed.
// Each run ends with one line in the local cost ledger (ledger.mjs, #156), finished or failed alike.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, writeFileSync, appendFileSync, mkdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { env, argv, exit, loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { commandArgv, loadConfig, modelFor, styleRules, systemLine } from './config.mjs';
import { ROLES, canWrite, finishRule as roleFinishRule, isRole, needsVerdict, roleRule, startupWrite } from './roles.mjs';
import { appendRun, issueOf, ledgerPath, logsDir, projectOf } from './ledger.mjs';
import { BATCH_NOTE, batchOne, chatUrl, deleteBatch, generationCost } from './batch.mjs';
import { realRelIfAllowed, realTarget, relPosix } from './guard.mjs';
import { parseVerdict } from './gate.mjs';
import { skillsFor } from './skills.mjs';
import { pickMode } from './mode.mjs';
import { pruneLogs } from './log-prune.mjs';
import { MODEL_TIMEOUT_MS, budgetCut, emptyReport, httpFailure, loopBody, oneshotBody, oneshotSystem, withBudget } from './oneshot.mjs';
import { STEP_DEFAULT, appendReminder, incompleteText, parseSteps } from './step-limit.mjs';
import { toolSchema } from './tool-schema.mjs';
import { callData, configHash, findingId, openTrace, towerName } from './trace.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i > 0 ? argv[i + 1] : d; };
// A --then file is a JSON list of { said, ask } with two non-empty strings each; anything else is null.
function readFollowUps(path) {
  let list;
  try { list = JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
  const text = (v) => typeof v === 'string' && v.trim() !== '';
  return Array.isArray(list) && list.every((t) => t !== null && typeof t === 'object' && text(t.said) && text(t.ask)) ? list : null;
}
// A missing --task used to reach readFileSync and fail with a raw fs error: a usage line is the answer.
const USAGE = `usage: node tools/squad/run.mjs --role <${Object.keys(ROLES).join('|')}> --task <file> [--model <id>] [--node <tower node>] [--steps 40] [--issue <n>] [--write a,b] [--repo <path>] [--base <rev>] [--oneshot [--session <id>] [--then <file>] | --batch | --loop]`;
if (argv.includes('--help')) { console.log(USAGE); exit(0); }
const taskFile = arg('task');
// Checked before any git call, so a bare invocation fails on the usage, not on the checkout.
if (!taskFile || !existsSync(taskFile)) { console.error(USAGE); exit(1); }
// --repo runs the squad in another worktree, so two tasks never share a checkout; without it, the checkout
// the command is run from.
const REPO = resolve(arg('repo') ?? execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim());
// The repo's own settings (tools/squad/squad.json): a bad file stops the run before anything is run or sent.
let config;
try { config = loadConfig(REPO); } catch (e) { console.error(e.message); exit(1); }
// --base sets the diff base for this run only (a branch stacked on an open PR diffs against its parent, not the global base).
// It is refused as an option, the same as squad.json's base, because git would read it as one.
// A bare `--base` (last, or followed by another flag) must not fall back to the global base silently.
const baseAt = argv.indexOf('--base');
if (baseAt > 0 && (argv[baseAt + 1] === undefined || argv[baseAt + 1].startsWith('--'))) { console.error('--base needs a revision'); exit(1); }
const base = arg('base') ?? config.base;
if (base.startsWith('-')) { console.error('--base must be a revision, not an option'); exit(1); }
// A base that is not an ancestor of HEAD (HEAD itself, another branch) yields an empty or wrong diff and hides the changes under review.
// Only the explicit flag is checked; config.base keeps its existing behaviour.
if (baseAt > 0) {
  try { execFileSync('git', ['merge-base', '--is-ancestor', base, 'HEAD'], { cwd: REPO, stdio: 'ignore' }); }
  catch { console.error(`--base ${/^[\w./~^-]{1,100}$/.test(base) ? base : 'the given value'} is not an ancestor of HEAD`); exit(1); }
  // HEAD is its own ancestor, so the check above passes for it; it diffs nothing, so it is refused here.
  const baseSha = execFileSync('git', ['rev-parse', '--verify', `${base}^{commit}`], { cwd: REPO, encoding: 'utf8' }).trim();
  if (baseSha === execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim()) {
    console.error(`--base ${/^[\w./~^-]{1,100}$/.test(base) ? base : 'the given value'} is HEAD: it must be an earlier commit`); exit(1);
  }
}
// squad.json "cli" is a path that runs as node on every live event, so it is trusted only in this runner's own checkout (#324).
// A --repo pointed at someone else's worktree could otherwise pick the code that runs here. Compared by real path.
const CHECKOUT = resolve(HERE, '..', '..');
const sameCheckout = (() => { try { return realpathSync(CHECKOUT) === realpathSync(REPO); } catch { return false; } })();
if (config.cli && !sameCheckout) console.error(`squad.json "cli" ignored: ${REPO} is not this runner's checkout (#324)`);
// The live-events helper is a sibling of this script, so a checkout carries its own copy, wherever it sits.
const EV = join(HERE, 'ev.sh');
// The issue is taken from --issue, else from the branch name; a detached or unreadable HEAD gives no branch.
const branch = (() => { try { return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim(); } catch { return ''; } })();
const issue = issueOf(arg('issue'), branch);
const role = arg('role');
// The role names the log file below, so only registry roles pass (no path characters from the command line).
if (!isRole(role)) { console.error(USAGE); exit(1); }
// The model is the explicit --model, else the config's model for the role; it must be a non-empty string.
// A bare --model (no value, or another flag next) would otherwise fall back silently to the role's default model.
const modelArg = argv.indexOf('--model');
if (modelArg > 0 && (argv[modelArg + 1] === undefined || argv[modelArg + 1].startsWith('--'))) { console.error(`--model needs a value: ${USAGE}`); exit(1); }
const model = arg('model') ?? modelFor(config, role);
if (typeof model !== 'string' || model.trim() === '') { console.error(`no model for ${role}: pass --model or set models.${role} in squad.json`); exit(1); }
// The write folders are checked here, before the key is read: a usage error must not be hidden by a missing key.
// A bad --write (empty, absolute or with "..") is refused with the usage, and a doc writer with no --write has no folders.
const dirs = startupWrite(role, arg('write'), config.write);
// A doc writer without --write has no folders to write to: say why, then the usage, so the fix is clear.
if (!dirs) {
  const reason = role === 'doc-writer' && arg('write') === undefined ? 'doc-writer needs --write <dirs>: it has no default folders' : `bad --write: ${arg('write')}`;
  console.error(`${reason}\n${USAGE}`);
  exit(2);
}
// The canonical node is the registry's, unless --node names one explicitly.
const node = arg('node') ?? ROLES[role].node;
const task = readFileSync(taskFile, 'utf8');
// Read before any request: a missing or refused skill fails the run here, naming it, with no paid call.
let skills;
try { skills = skillsFor(REPO, config, role, task); } catch (e) { console.error(e.message); exit(1); }
// Checked before any key or request: NaN, 0, a fraction, an empty value or a trailing --steps (arg gives undefined) is refused.
const maxSteps = argv.includes('--steps') ? parseSteps(arg('steps') ?? '') : STEP_DEFAULT;
if (maxSteps === null) { console.error(`--steps must be a whole number of at least 1, got "${arg('steps') ?? ''}"`); exit(1); }
// Modes (mode.mjs): reviewer and security answer in one request by default; the coder always needs its tools.
let picked;
try {
  picked = pickMode({ role, flags: { oneshot: argv.includes('--oneshot'), batch: argv.includes('--batch'), loop: argv.includes('--loop') }, pace: env.SQUAD_PACE });
} catch (e) { console.error(e.message); exit(1); }
const { mode, why } = picked;
// --session and --then shape one request, so they need --oneshot. Checked before any key is read.
if ((argv.includes('--session') || argv.includes('--then')) && !argv.includes('--oneshot')) { console.error('--session and --then need --oneshot'); exit(1); }
const followUps = argv.includes('--then') ? readFollowUps(arg('then')) : [];
if (followUps === null) { console.error(`--then needs a JSON list of {said, ask} strings: ${arg('then') ?? 'no file given'}`); exit(1); }
// The mode that was paid for: a batch that has no endpoint for the model falls back to oneshot, and the ledger says so.
let paidMode = mode;
console.log(`mode: ${mode}${why === 'pace' ? ` (SQUAD_PACE=${env.SQUAD_PACE})` : why === 'default' ? ` (default for ${role})` : ''}`);
// A packed review names the commit it was made from; the merge gate reads it from this output, not from the file's mtime.
// Only the third line counts: pack.mjs writes it there, and a quoted diff or issue body could carry the same text
// further down, which must not supply a commit.
// Line 2 is always the runner's, even when the task has no commit (then "none"). Otherwise the model's answer would
// start on line 2, where the gate reads the commit, and the model could print a forged "reviewed:" line there.
const reviewed = /^Reviewed commit: ([0-9a-f]{40})$/.exec(task.split('\n')[2] ?? '');
console.log(`reviewed: ${reviewed?.[1] ?? 'none'}`);
// pack.mjs leaves a "[… cut N KB]" marker where it trimmed the diff. The gate reads this header line, so a pass that
// saw a cut diff cannot read as full coverage. Printed only when there is a marker, and before the model answers.
// Only a marker alone on its line counts: pack.mjs writes it that way, while a packed file's source or a diff line
// (prefixed with +, - or a space) can quote the same text inside a line and must not count as a trim.
const cuts = [...task.matchAll(/^\[… cut (\d+) KB\]$/gm)];
if (cuts.length > 0) console.log(`trimmed: ${cuts.reduce((sum, m) => sum + Number(m[1]), 0)} KB`);
const DOT = '.' + 'env';
// The key file is the one the voice feature reads (src/server/plugin.ts): ~/.config/flow-tower/.env, or
// FLOW_TOWER_HOME. The git-ignored .env of the checkout is the fallback. Real environment variables win.
// A worktree has no copy of that ignored file: the main checkout (parent of the shared .git) is tried last.
// An empty FLOW_TOWER_HOME counts as unset, as it does for squad key, which writes the user folder.
const USER_ENV = join(env.FLOW_TOWER_HOME || join(homedir(), '.config', 'flow-tower'), DOT);
const MAIN = dirname(resolve(REPO, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: REPO, encoding: 'utf8' }).trim()));
for (const f of [USER_ENV, join(REPO, DOT), join(MAIN, DOT)]) {
  if (!env.OPENROUTER_API_KEY && existsSync(f)) loadEnvFile(f);
}
// A user of the kit has no git-ignored key file in the project, so the first fix named is the one that stores the key.
// The command must work from a clone: the checkout two levels above tools/squad when it has the CLI, else the path init wrote to .cli.
const checkoutCli = join(resolve(HERE, '..', '..'), 'bin', 'flow-tower.js');
const cliFromFile = existsSync(join(HERE, '.cli')) ? readFileSync(join(HERE, '.cli'), 'utf8').trim() : '';
// The same order ev.sh uses: an exported FLOW_TOWER_CLI first, then the path init wrote to .cli.
const hintCli = existsSync(checkoutCli) ? checkoutCli : env.FLOW_TOWER_CLI || cliFromFile;
const keyCommand = hintCli ? `node ${hintCli} squad key` : 'flow-tower squad key';
if (!env.OPENROUTER_API_KEY) { console.error(`no key: run "${keyCommand}" (it stores the key in ${USER_ENV}), or export OPENROUTER_API_KEY`); exit(1); }

// Old role logs are pruned before this run writes its own (#357), in the folder beside the ledger (#453).
// Pruning must never stop a run, so errors are ignored.
// A log holds the packed code and the model's answer, so a folder the run creates is private (#459).
const LOGS = logsDir(env);
mkdirSync(LOGS, { recursive: true, mode: 0o700 });
try { pruneLogs(LOGS); } catch { /* keep running */ }
const log = join(LOGS, `${role}-${Date.now()}.log`);
// squad.json no longer names the checkout (machine-local, #265): init writes its path to .cli, git-ignored beside this script.
// A squad.json that still has "cli" keeps working, and wins.
const CLI_FILE = join(HERE, '.cli');
// A relative path resolves against the runner's checkout, never against --repo.
const cliRaw = (sameCheckout && config.cli) || (existsSync(CLI_FILE) ? readFileSync(CLI_FILE, 'utf8').trim() : '');
const cliPath = cliRaw ? resolve(CHECKOUT, cliRaw) : '';
const note = (s) => appendFileSync(log, `${s}\n`);
// Run through sh so the helper needs no executable bit, and drop undefined arguments (a missing --node).
// The helper finds the tower from its environment (ev.sh): the project's cli, tower and source go in unless the user
// already exported them. The API key is dropped from the copy: the helper has no use for it.
const { OPENROUTER_API_KEY: _key, ...evEnv } = env;
const evChildEnv = {
  ...evEnv,
  ...(cliPath && !env.FLOW_TOWER_CLI && { FLOW_TOWER_CLI: cliPath }),
  ...(!env.SQUAD_TOWER && { SQUAD_TOWER: config.tower }),
  ...(!env.SQUAD_SOURCE && { SQUAD_SOURCE: config.source }),
};
const emit = (...a) => { try { execFileSync('sh', [EV, ...a.filter((x) => x !== undefined).map(String)], { stdio: 'ignore', env: evChildEnv }); } catch { /* tower offline */ } };
// One start and one terminal end per run; the exit handler below closes a started role on every other exit.
// Kept inline: a separate module would need a new entry in the installer's runner manifest (squad-local.ts).
let agentOpen = false;
const agentStart = (message) => { agentOpen = true; emit('agent.start', node, message); };
const agentEnd = (status, message) => { if (!agentOpen) return; agentOpen = false; emit('agent.end', node, message, status); };

const SECRET = /(^|\/)(\.env[^/]*|.*\.(key|pem|p12|pfx|crt)|id_rsa[^/]*|\.npmrc|\.git|node_modules|\.ssh|\.config\/flow-tower)(\/|$)/i;
// Reviewers are read-only; the coder writes src/ tests/ e2e/, or the folders a task names with --write a,b (dirs, checked above).
const WRITABLE = canWrite(role) ? new RegExp(`^(${dirs.map((d) => d.replace(/[.]/g, "\\.")).join("|")})(/|$)`) : /^$/;
const SCRATCH = /(^|\/)(tmp[-_.]|zz[-_]|[^/]*(probe|scratch)[^/]*$)/i;
const inRepo = (p) => {
  const abs = resolve(REPO, String(p ?? ''));
  const rel = relPosix(REPO, abs);
  if (!rel || rel.startsWith('..') || SECRET.test(rel)) throw new Error(`path not allowed: ${p}`);
  return { abs, rel };
};
// Reads follow symlinks, so the real path is checked as well: a link inside the repo must not reach a key file.
const readRel = (p) => {
  const r = inRepo(p);
  if (realRelIfAllowed({ repo: REPO, abs: r.abs, secret: SECRET, writable: /^/ }) === null) throw new Error(`path not allowed: ${p}`);
  return r;
};
// Every write is checked on its real path, so a symlink inside the repo cannot lead the write out of it (#169 review).
// Returns the real path to write to; the role's writable folders and the secret patterns still apply.
const writable = (abs, rel) => {
  if (!WRITABLE.test(rel)) throw new Error(`read-only for ${role}: ${rel}`);
  const real = realRelIfAllowed({ repo: REPO, abs, secret: SECRET, writable: WRITABLE });
  if (real === null) throw new Error(`write outside the repo or through a link: ${rel}`);
  return realTarget(abs);
};
const git = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8', maxBuffer: 20e6 });
const cap = (s, n = 40_000) => (s.length > n ? `${s.slice(0, n)}\n…[cut ${s.length - n} chars]` : s);
// The project's commands run without the key (#265): the coder writes the tests they run, so a test could read it.
const sh = (cmd, a) => {
  // SIGTERM alone lets a child that ignores it outlive the timeout, so the kill is SIGKILL.
  try { return cap(execFileSync(cmd, a, { cwd: REPO, encoding: 'utf8', maxBuffer: 50e6, timeout: 600_000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'], env: evEnv }), 20_000); }
  catch (e) { return cap(`EXIT ${e.status}\n${e.stdout ?? ''}\n${e.stderr ?? ''}`, 20_000); }
};

// Commands come from the repo's config and run without a shell (commandArgv). An old task file that asks for
// "vitest" still gets the test command, but the alias is not advertised in the tool's enum.
const runCmd = (name, file) => { const av = commandArgv(config.commands[name], file); return sh(av[0], av.slice(1)); };
const ALIAS = { vitest: 'test' };
const RUNS = {
  ...Object.fromEntries(['check', 'typecheck', 'lint'].filter((n) => config.commands[n]).map((n) => [n, () => runCmd(n)])),
  ...(config.commands.test && { test: (f) => runCmd('test', readRel(f).rel) }),
  // The dirs a task may touch (--write) are the ones worth reviewing: a reviewer of tools/ would see nothing otherwise.
  // The commit list comes first, so a read-only role can confirm the commits it judges (a step's commit must exist).
  // The diff runs from the merge base, not the base itself: a base that moved on would show its later commits as reverted.
  diff: () => cap(`${git('log', '--no-color', '--oneline', '-n', '50', `${base}..HEAD`)}\n${git('diff', '--no-color', '--no-ext-diff', '--no-textconv', '--no-relative', '--src-prefix=a/', '--dst-prefix=b/', git('merge-base', base, 'HEAD').trim(), '--', ...dirs)}`),
  status: () => git('status', '--short'),
  ...(config.extras.includes('validate') && { validate: (f) => sh('node', [cliPath, 'validate', f ? readRel(f).rel : 'examples', '--json']) }),
  // An example script in dry-run mode (the coder could not verify scripts/*.mjs otherwise, #75). The key is
  // removed from the child environment, so nothing paid can run whatever the script does.
  ...(config.extras.includes('dryrun') && { dryrun: (f) => {
    const { rel } = readRel(f);
    if (!/^examples\/[^/]+\/scripts\/[^/]+\.mjs$/.test(rel)) throw new Error('dryrun: file must be examples/<name>/scripts/<script>.mjs');
    const { OPENROUTER_API_KEY: _drop, ...childEnv } = env;
    // The output file goes to the system temp folder: the repo must not collect run leftovers.
    const out = join(tmpdir(), `flow-tower-dryrun-${process.pid}.md`);
    try { return cap(execFileSync('node', [rel, '--dry-run', '--out', out], { cwd: REPO, env: childEnv, encoding: 'utf8', timeout: 120_000, stdio: ['ignore', 'pipe', 'pipe'] }), 20_000); }
    catch (e) { return cap(`EXIT ${e.status}\n${e.stdout ?? ''}\n${e.stderr ?? ''}`, 20_000); }
  } }),
};
const tools = {
  list_files: ({ dir = '.' }) => cap(git('ls-files', '--', readRel(dir === '.' ? 'src' : dir).rel)),
  read_file: ({ path, from = 1, to = 2000 }) => {
    const { abs } = readRel(path);
    const lines = readFileSync(abs, 'utf8').split('\n');
    return cap(lines.slice(from - 1, to).map((l, i) => `${from + i}\t${l}`).join('\n'));
  },
  // -e keeps a pattern that starts with a dash (e.g. --pattern) from being read as a git option. Only git grep's
  // exit 1 means no match; any other failure (a bad regex, a git error) is reported instead of read as an empty search.
  grep: ({ pattern, path = '.' }) => {
    try { return cap(git('grep', '-n', '-I', '-E', '-e', String(pattern), '--', path === '.' ? '.' : readRel(path).rel), 15_000); }
    catch (e) {
      if (e.status === 1) return 'no match';
      // A refused path throws before git runs, so it has no stderr: its message is the reason.
      return `grep failed: ${String(e.stderr || e.message || '').trim().split('\n')[0].slice(0, 200)}`;
    }
  },
  // A write goes where its real path (symlinks followed) says, so that path is what is checked (guard.mjs).
  edit_file: ({ path, old, new: next }) => {
    const { abs, rel } = inRepo(path);
    const real = writable(abs, rel);
    const text = readFileSync(real, 'utf8');
    const n = text.split(old).length - 1;
    if (n !== 1) throw new Error(`old text found ${n} times: it must match exactly once`);
    writeFileSync(real, text.replace(old, () => next));
    return `edited ${rel}`;
  },
  write_file: ({ path, content }) => {
    const { abs, rel } = inRepo(path);
    // The coder kept leaving probe files despite the prompt (#75 finding 8): refuse them at the tool.
    if (SCRATCH.test(rel)) throw new Error(`probe/scratch files are not allowed in the repo: ${rel}. Use run vitest on a real test file, or reason from the code.`);
    const real = writable(abs, rel);
    mkdirSync(dirname(real), { recursive: true });
    writeFileSync(real, content);
    return `wrote ${rel}`;
  },
  // Without a delete tool the coder replaced a file it was told to remove with an empty placeholder (#75).
  delete_file: ({ path }) => {
    const { abs, rel } = inRepo(path);
    const real = writable(abs, rel);
    if (!existsSync(real)) return `not there: ${rel}`;
    rmSync(real);
    return `deleted ${rel}`;
  },
  run: ({ command, file }) => {
    const name = ALIAS[command] ?? command;
    const f = Object.hasOwn(RUNS, name) ? RUNS[name] : undefined;
    if (!f) throw new Error(`commands: ${Object.keys(RUNS).join(', ')}`);
    return f(file);
  },
};
const TOOLS = toolSchema({ role, dirs, runNames: Object.keys(RUNS), base });

// A reviewer or security answer is read by the merge gate, which needs the JSON verdict (gate.mjs): prose is refused.
// The coder's report is free text, so its prompt keeps the report rule.
const finishRule = roleFinishRule(role);
const hasVerdict = (text) => { try { parseVerdict(text); return true; } catch { return false; } };
const messages = [
  { role: 'system', content: `You are the ${role} of a dev squad working on ${systemLine(config, REPO)}. You work only through the tools. ${styleRules(config)}${config.rules.map((r) => ` ${r}`).join('')} ${roleRule(role)} ${finishRule}${skills}` },
  { role: 'user', content: task },
];
let cost = 0;
// The loop asks a reviewer or security for its verdict once more when a finish report has none (#322).
let verdictAsks = 0;
// Set when a batch answer's cost could not be read: the ledger then gets null and costUnknown, not a false 0.
let costUnknown = false;
let promptTokens = 0, cachedTokens = 0, outputTokens = 0;
// A failed run still cost money, so every exit writes its line; steps counts the model calls that completed.
let recorded = false, stepsDone = 0, recordedOutcome = 'crash';
const trace = await openTrace(env, { tower: towerName(env, REPO), project: projectOf(REPO), job: issue, phase: env.SQUAD_STEP || null });
const runId = `${role}-${Date.now()}-${randomBytes(3).toString('hex')}`;
const commit = (() => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim(); } catch { return null; } })();
const record = (outcome, steps) => {
  recorded = true;
  recordedOutcome = outcome;
  const ended = Date.now();
  const endedCost = costUnknown ? null : Number(cost.toFixed(6));
  appendRun(ledgerPath(env), { ts: new Date().toISOString(), project: projectOf(REPO), issue, role, model, steps, cost: endedCost, ...(costUnknown && { costUnknown: true }), promptTokens, cachedTokens, outcome, mode: paidMode });
  trace.endRun(runId, { ended, outcome, mode: paidMode, cost: endedCost, promptTokens, cachedTokens, outputTokens });
  trace.close();
};
// An unhandled throw (two failed fetches, a bad JSON body) ends the process without any explicit record: the exit
// handler catches those. appendFileSync is synchronous, so the write completes inside the handler.
// The same handler closes a started role: a refused request, a cut answer, a crash or a signal all end here as error.
// Normal exits already ended it with ok or error, so agentEnd is then a no-op.
process.on('exit', () => { if (!recorded) record('crash', stepsDone); agentEnd('error', `${role} on ${model}: ${recordedOutcome}`); });
const systemText = mode === 'loop' ? messages[0].content : oneshotSystem(role, REPO, config, skills);
trace.startRun({
  id: runId, agent: role, model, node, commit, started: Date.now(), parentId: env.SQUAD_PARENT_RUN || null,
  configHash: configHash({ model, system: systemText, tools: mode === 'loop' ? TOOLS : undefined }),
});
const inputAt = Date.now();
const traceInput = (name, input) => trace.event({ kind: 'input', name, input, runId, started: inputAt, ended: inputAt });
// The loop's first message ends with the skills, so they are cut off it; the one-request system text is built without them.
traceInput('role', mode === 'loop' ? messages[0].content.slice(0, messages[0].content.length - skills.length) : oneshotSystem(role, REPO, config));
if (skills) traceInput('skills', skills);
traceInput('task', task);
for (const t of followUps) traceInput('follow-up', t.ask);
const traceCall = (started, status, data, output) => trace.event({ kind: 'call', name: model, runId, started, ended: Date.now(), status, data, output });
const traceFindings = (text) => {
  const at = Date.now();
  parseVerdict(text).findings.forEach((f, i) => trace.event({ kind: 'finding', id: findingId(runId, i + 1), name: f?.file, runId, started: at, ended: at, data: f }));
};
const traceReport = (text) => {
  const at = Date.now();
  trace.event({ kind: 'report', name: role, output: text, runId, started: at, ended: at, data: needsVerdict(role) ? { verdict: parseVerdict(text).verdict } : undefined });
};
const errorText = (e) => String(e?.message ?? e).slice(0, 300);
// A default-handled SIGINT or SIGTERM kills the process without emitting 'exit', so a run stopped with Ctrl-C
// (the usual answer to a stuck model call) left no ledger line. Listening here records it; exit() then sets the code.
// A pending batch is deleted first: exit() skips batchOne's finally, and a batch is kept 30 days otherwise.
// The DELETE is bounded to 5 s so a dead network cannot hold the interrupt forever.
let pendingBatch;
const onInterrupt = async (code) => {
  if (pendingBatch) {
    const id = pendingBatch;
    pendingBatch = undefined;
    const gone = await deleteBatch(env.OPENROUTER_API_KEY, id, AbortSignal.timeout(5_000));
    console.log(gone ? `squad batch ${id}: deleted on interrupt` : `squad batch ${id}: not deleted on interrupt, delete it by hand`);
  }
  if (!recorded) record('interrupted', stepsDone);
  exit(code);
};
process.on('SIGINT', () => { onInterrupt(130); });
process.on('SIGTERM', () => { onInterrupt(143); });
// One request with no tools, shared by --oneshot and by a batch that fell back. No retry on the 10 min cap:
// one long answer, the failure is the answer.
async function oneshotCall(body) {
  const started = Date.now();
  const r = await fetch(chatUrl(), {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'Flow Tower dev-squad' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
  }).catch((e) => { traceCall(started, 'error', { error: errorText(e) }); throw e; });
  if (!r.ok) { const f = await httpFailure(r); traceCall(started, 'error', { error: f.slice(0, 300) }); note(f); record('http-error', 0); console.log(f); exit(1); }
  const out = await r.json().catch((e) => { traceCall(started, 'error', { error: errorText(e) }); throw e; });
  traceCall(started, 'ok', callData(out), out.choices?.[0]?.message?.content);
  return { content: out.choices?.[0]?.message?.content, usage: out.usage ?? {}, finishReason: out.choices?.[0]?.finish_reason, generationId: out.id };
}
// One session per run: OpenRouter keeps it on the provider that holds its prompt cache (cached input: DeepSeek 0.1x, Z.ai ~0.2x).
const session = arg('session') ?? `${role}-${Date.now()}`;
agentStart(`${role} on ${model}`);
note(`# ${role} ${model}\n${task}\n`);
// One request (or one batch) with the task as the whole input: no tool loop, one step, then exit.
if (mode !== 'loop') {
  const body = oneshotBody({ model, system: oneshotSystem(role, REPO, config, skills), task, session, then: followUps });
  let answer;
  if (mode === 'oneshot') answer = await oneshotCall(body);
  else {
    // The batch is slower but about half the price; BATCH_NOTE says where the inputs stay meanwhile.
    console.log(BATCH_NOTE);
    const progress = (line) => { console.log(line); emit('log', node, line.slice(0, 120)); };
    const batchStarted = Date.now();
    const res = await batchOne({ key: env.OPENROUTER_API_KEY, body, log: progress, onCreated: (id) => { pendingBatch = id; } });
    pendingBatch = undefined;
    if (res.ok) traceCall(batchStarted, 'ok', callData({ usage: res.usage, choices: [{ finish_reason: res.finishReason }] }), res.content);
    else traceCall(batchStarted, 'error', { error: String(res.error).slice(0, 300) });
    if (res.noBatch) {
      // Not every model has a batch endpoint: the review still runs, at full price, and the ledger says so.
      console.log(`${model} has no batch endpoint: falling back to --oneshot (full price)`);
      paidMode = 'oneshot';
      answer = await oneshotCall(body);
    } else {
      if (!res.ok) { note(`batch error ${res.error}`); record('batch-error', 0); console.log(`batch failed: ${res.error}`); exit(1); }
      answer = { content: res.content, usage: res.usage, generationId: res.generationId, finishReason: res.finishReason };
    }
  }
  // Every answer is accounted, empty or not: a reply cut at the cap still bills its reasoning tokens.
  const account = async (a) => {
    // A batch result has no usage.cost: it is read from the generation endpoint. Still unknown is null, never a false 0.
    let callCost = a.usage.cost;
    if (typeof callCost !== 'number' && a.generationId) {
      callCost = await generationCost({ key: env.OPENROUTER_API_KEY, id: a.generationId, log: (l) => note(l) });
    }
    // Once any call's cost is unknown, the run's cost is unknown (null in the ledger): a retry must not overwrite that.
    if (typeof callCost !== 'number') costUnknown = true;
    else cost += callCost;
    promptTokens += a.usage.prompt_tokens ?? 0;
    cachedTokens += a.usage.prompt_tokens_details?.cached_tokens ?? 0;
    outputTokens += a.usage.completion_tokens ?? 0;
  };
  await account(answer);
  // Reasoning can use the whole output budget and leave the content empty: one retry with twice the budget.
  if (mode === 'oneshot' && budgetCut(answer)) {
    // The first answer is logged and printed before the retry, so a run that cost two calls shows both.
    const first = emptyReport(answer);
    note(first);
    console.log(first);
    const retry = withBudget(body);
    console.log(`the model used its whole output budget reasoning: retrying once with max_tokens ${retry.max_tokens}`);
    answer = await oneshotCall(retry);
    await account(answer);
  }
  const { content } = answer;
  if (typeof content !== 'string' || content === '') { const why = emptyReport(answer); note(why); record('empty-answer', 1); console.log(`${why} · ${model} · ${costUnknown ? 'cost unknown' : `$${cost.toFixed(4)}`}`); exit(1); }
  stepsDone = 1;
  const cached = promptTokens ? Math.round((100 * cachedTokens) / promptTokens) : 0;
  const shown = costUnknown ? 'cost unknown' : `$${cost.toFixed(4)}`;
  // A cut answer (finish_reason 'length' at the token cap) is not a finished review: its JSON is incomplete, and the
  // merge gate would only find that later. Its cost is already counted above, so the ledger says what it cost.
  // A null finish_reason is an absent reason, not a cut. The provider's value is printed only when it is a plain
  // token: anything else (a newline, say) could forge lines in the run log, so it is shown as 'unknown'.
  if (answer.finishReason != null && answer.finishReason !== 'stop') {
    const reason = /^[\w.-]{1,40}$/.test(String(answer.finishReason)) ? answer.finishReason : 'unknown';
    note(`truncated answer (finish_reason: ${reason})`);
    record('truncated-answer', 1);
    console.log(`truncated answer (finish_reason: ${reason}) · ${model} · ${shown}`);
    exit(1);
  }
  // A reviewer or security answer with no JSON verdict is a failed run here, not a gate surprise later (#322).
  if (needsVerdict(role) && !hasVerdict(content)) { note('no JSON verdict'); record('no-verdict', 1); console.log(`no JSON verdict · ${model} · ${shown}`); exit(1); }
  note(`\n[finish] ${content}\n\ncost ${shown}`);
  if (needsVerdict(role)) traceFindings(content);
  traceReport(content);
  record('finish', 1);
  agentEnd('ok', `${role} on ${model} done (${shown}, ${paidMode})`);
  console.log(`${content}\n\n--- ${model} · 1 step · ${shown} · cache ${cached}% of ${promptTokens} prompt tokens${paidMode === 'batch' ? ' (batch)' : ''}${trace.on ? ` · run ${runId}` : ''} · log ${log}`);
  exit(0);
}
// The last assistant text of the loop: printed, labelled INCOMPLETE, if the cap is reached. Never read as a verdict.
let lastText = '';
for (let step = 0; step < maxSteps; step++) {
  // The reminder is for the last two calls only; appendReminder keeps the tool results paired and the roles alternating.
  appendReminder(messages, maxSteps - step);
  // A call stuck for minutes, or whose answer is cut off while it is read, is retried once, then the run stops.
  // Each attempt is its own call event, so a retried request shows both.
  let callStart;
  const ask = async () => {
    callStart = Date.now();
    const r = await fetch(chatUrl(), {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'Flow Tower dev-squad' },
      body: JSON.stringify(loopBody({ model, messages, tools: TOOLS, session })),
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    }).catch((e) => { traceCall(callStart, 'error', { error: errorText(e) }); throw e; });
    if (!r.ok) return { r };
    const out = await r.json().catch((e) => { traceCall(callStart, 'error', { error: errorText(e) }); throw e; });
    return { r, out };
  };
  let res;
  try { res = await ask(); } catch { emit('log', node, `step ${step + 1}: the call failed, retrying`, 'error'); res = await ask(); }
  const { r, out } = res;
  if (!r.ok) { const f = await httpFailure(r); traceCall(callStart, 'error', { error: f.slice(0, 300) }); note(f); record('http-error', step); console.log(f); exit(1); }
  traceCall(callStart, 'ok', callData(out), out.choices?.[0]?.message?.content);
  stepsDone++;
  // A call with no usage.cost makes the run's cost unknown, the same as a batch answer: never a false 0.
  if (typeof out.usage?.cost === 'number') cost += out.usage.cost;
  else costUnknown = true;
  promptTokens += out.usage?.prompt_tokens ?? 0;
  cachedTokens += out.usage?.prompt_tokens_details?.cached_tokens ?? 0;
  outputTokens += out.usage?.completion_tokens ?? 0;
  const cached = promptTokens ? Math.round((100 * cachedTokens) / promptTokens) : 0;
  const msg = out.choices?.[0]?.message ?? {};
  messages.push({ role: 'assistant', content: msg.content ?? null, ...(msg.tool_calls?.length && { tool_calls: msg.tool_calls }) });
  if (msg.content) note(`\n[assistant] ${msg.content}`);
  if (msg.content?.trim()) lastText = msg.content;
  emit('log', node, `step ${step + 1} · $${cost.toFixed(3)} · cache ${cached}%${msg.content ? ` · ${msg.content.replace(/\s+/g, ' ').slice(0, 80)}` : ''}`);
  if (!msg.tool_calls?.length) { messages.push({ role: 'user', content: 'Use the tools; call finish with your report when done.' }); continue; }
  let reask = false;
  // A finish sent with other calls was written before their results existed: it is refused until it comes alone.
  const mixed = msg.tool_calls.some((c) => c.function.name === 'finish') && msg.tool_calls.some((c) => c.function.name !== 'finish');
  // One ask per reply, however many of its finish calls are refused: a reply with two prose reports is still one request
  // for a verdict. The run fails only when a later reply is refused again.
  let askedThisReply = false;
  for (const c of msg.tool_calls) {
    let a = {};
    try { a = JSON.parse(c.function.arguments || '{}'); } catch { /* reported below */ }
    if (c.function.name === 'finish') {
      // The other calls of this reply still run and get their results; the loop then asks the model again as usual.
      if (mixed) {
        note(`\n[finish] refused: sent with other tool calls`);
        messages.push({ role: 'tool', tool_call_id: c.id, content: 'Not accepted: call finish alone, in a later reply, after you have read the results of your other tool calls.' });
        continue;
      }
      // One re-ask for the verdict; a second prose report ends the run. The tool result keeps the call paired.
      if (needsVerdict(role) && !hasVerdict(a.report)) {
        note(`\n[finish] no JSON verdict: ${String(a.report ?? '').slice(0, 300)}`);
        if (!askedThisReply) {
          askedThisReply = true;
          if (++verdictAsks > 1) { record('no-verdict', step + 1); agentEnd('error', `${role} on ${model}: no JSON verdict`); console.log(`no JSON verdict after a second request · ${model} · $${cost.toFixed(4)}`); exit(1); }
        }
        // The user message waits until every tool call of this reply has its result: a message in between would break the pairing.
        messages.push({ role: 'tool', tool_call_id: c.id, content: 'Not accepted: no JSON verdict.' });
        reask = true;
        continue;
      }
      note(`\n[finish] ${a.report}\n\ncost $${cost.toFixed(4)}`);
      if (needsVerdict(role)) traceFindings(a.report);
      traceReport(a.report);
      record('finish', step + 1);
      agentEnd('ok', `${role} on ${model} done ($${cost.toFixed(3)}, cache ${cached}%)`);
      console.log(`${a.report}\n\n--- ${model} · ${step + 1} steps · $${cost.toFixed(4)} · cache ${cached}% of ${promptTokens} prompt tokens${trace.on ? ` · run ${runId}` : ''} · log ${log}`);
      exit(0);
    }
    const toolStarted = Date.now();
    let result;
    // Own keys only: a model's "constructor" or "toString" would otherwise reach Object.prototype and run an inherited function.
    try { result = String(Object.hasOwn(tools, c.function.name) ? tools[c.function.name](a) : `unknown tool ${c.function.name}`); } catch (e) { result = `ERROR: ${e.message}`; }
    note(`\n[${c.function.name}] ${JSON.stringify(a).slice(0, 300)}\n→ ${result.slice(0, 600)}`);
    // Every call shows on the tower, reads included: a reviewer only reads, and must not look idle.
    const what = a.path ?? a.command ?? a.pattern ?? a.dir ?? '';
    const failed = ['ERROR', 'EXIT', 'unknown tool', 'grep failed'].some((p) => result.startsWith(p));
    trace.event({ kind: 'tool', name: c.function.name, runId, started: toolStarted, ended: Date.now(), status: failed ? 'error' : 'ok', input: JSON.stringify(a), output: result, data: { target: what } });
    emit('log', node, `${c.function.name} ${what}${failed ? ' ✗' : ''}`.slice(0, 120), failed ? 'error' : 'ok');
    messages.push({ role: 'tool', tool_call_id: c.id, content: result });
  }
  if (reask) messages.push({ role: 'user', content: 'Your report is not the JSON verdict the task asks for. Call finish again with only that JSON, then the Known gaps line.' });
}
record('step-cap', maxSteps);
agentEnd('error', `${role} on ${model}: step cap`);
console.log(`step cap reached · $${cost.toFixed(4)} · log ${log}`);
// Stderr, not stdout: the gate and parseVerdict read stdout, and partial model text must never pass there as a verdict.
console.error(incompleteText(lastText));
// The cap is a failure: exit 0 here used to read as a finished run.
exit(1);
