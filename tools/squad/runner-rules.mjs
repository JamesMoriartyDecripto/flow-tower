import { lstatSync, realpathSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { matchesEntry } from './files-check.mjs';
import { dirOf } from './step-scope.mjs';

// An area named here needs a human to sign off the plan before any code is written. It is tested on the issue text and
// the plan's words, so naming a word in prose is enough. The control files are a separate rule (CONTROL_FILE): they are
// tested on file paths only, so an issue that mentions package.json as context is not stopped by the mention alone.
export const SENSITIVE = /auth|billing|payment|migration|permission|secret|privacy|personal|pii|gdpr/i;
// CI and runner files need a person because a change to them changes how the checks and the squad itself run. Tested on
// file paths (plan step files and fix files), never on prose.
const CONTROL_FILE = /(^|\/)(\.github|tools\/squad)\/|(^|\/)package(-lock)?\.json$/i;
// A Files entry can name a directory or a glob, and files-check treats that as covering every path under or matching it,
// so a control file is also reached through such an entry. The entry is stripped of its markers ("+" and " (optional)")
// first, then the same matchesEntry rule files-check uses decides whether it covers one of the sample control paths.
const CONTROL_SAMPLES = ['.github/x', 'tools/squad/x', 'package.json', 'package-lock.json'];
export function controlEntry(entry) {
  // One pass over any trailing run of markers, so "+ (optional)", "++" and "(optional)+" all strip fully.
  const path = String(entry).replace(/(\s*\(optional\)|\+)+$/, '').trim();
  if (CONTROL_FILE.test(path) || CONTROL_SAMPLES.some((c) => matchesEntry(path, c))) return true;
  // The coder may write the whole folder of a literal entry (writeDirsFor), so the sign-off must look at that folder too:
  // "tools/helper.mjs" lets the coder write all of tools/, which holds tools/squad/x.
  // Lower-cased because macOS file systems ignore case, so "Tools/helper.mjs" reaches the same folder.
  if (!path.includes('*') && CONTROL_SAMPLES.some((c) => c.startsWith(dirOf(path).toLowerCase() + '/'))) return true;
  // A glob can reach any name under its literal prefix, so a sample cannot stand for it: "tools/*/runner-core.mjs" matches
  // no sample, yet it reaches tools/squad/runner-core.mjs. An empty prefix ("**/x", "*.json") reaches everything.
  const star = path.indexOf('*');
  return star >= 0 && CONTROL_SAMPLES.some((c) => c.startsWith(path.slice(0, star)));
}

// A Files path must be a regular file or a path that does not exist yet (a fix may create it). lstat, not stat, so a
// link in the last segment is seen as a link. A link in a parent folder is left to run.mjs, which checks every coder
// write on its real path (#169).
// Only a regular file passes, so a FIFO, socket, device or directory is refused. Only ENOENT means the path does not
// exist yet; any other error (e.g. EACCES) is refused, since the check cannot see what is there.
export const isNotRegular = (p) => {
  try { return !lstatSync(p).isFile(); } catch (err) { return err.code !== 'ENOENT'; }
};

export const lastLines = (text, k) => String(text ?? '').split('\n').slice(-k).join('\n');

// Joins the line breaks of a text into spaces, so a finding written into a list stays on its one line.
export const oneLine = (s) => s.replace(/[\r\n]+/g, ' ');

const CONVENTIONAL_TYPE = /^(feat|fix|docs|test|refactor|perf|chore|build|ci)(\([^)]*\))?!?: /;
export function workTitle(issue) {
  const line = scrub(issue.title).replace(/[\x00-\x1f\x7f]/g, ' ').trim();
  if (CONVENTIONAL_TYPE.test(line)) return line;
  const type = (issue.labels ?? []).some((l) => l.name === 'bug') ? 'fix' : 'feat';
  return `${type}: ${line}`;
}

// Secrets that a child process may print. Each match becomes [redacted], so a failure reason posted on the public
// issue cannot carry a key. The patterns are the shapes of the keys this repo uses; ordinary text is left alone.
// Matching is case-insensitive because a secret is printed in lower case as often as upper case.
const SECRETS = [
  /sk-or-[A-Za-z0-9_-]{10,}/g,
  /gh[pousr]_[A-Za-z0-9]{20,}/g,
  /github_pat_[A-Za-z0-9_]{20,}/g,
  /Bearer\s+\S+/gi,
  // Covers NAME=value, NAME: value and NAME = value for names that contain key, token, secret or password.
  /[\w-]*(key|token|secret|password)[\w-]*\s*[:=]\s*\S+/gi,
];
// Local folders that a failure output may name: the home folder (which holds the user name) and the temp folder. Each is
// also listed under its real path (macOS /var is /private/var). The longest prefix goes first, so a temp folder inside
// the home keeps its <tmp> label.
const LOCAL_PATHS = [[homedir(), '~'], [tmpdir(), '<tmp>']].flatMap(([dir, label]) => {
  let forms;
  try { forms = [...new Set([dir, realpathSync(dir)])]; } catch { forms = [dir]; }
  return forms.map((p) => [p, label]);
}).sort((a, b) => b[0].length - a[0].length);
// The issue is public, so a local folder name is replaced too. A prefix of length 1 or less (a home of "/") is skipped,
// since it would match every path.
export function scrub(text, paths = LOCAL_PATHS) {
  const redacted = SECRETS.reduce((t, re) => t.replace(re, '[redacted]'), String(text ?? ''));
  return paths.reduce((t, [prefix, label]) => (prefix.length > 1 ? t.split(prefix).join(label) : t), redacted);
}

// A stop is a failed check: its message is the reason the issue is written up with.
export class Stop extends Error {}
export const stop = (reason) => { throw new Stop(reason); };
