// Container facts: non-root enforced by manifests, and whether a shell entrypoint forwards SIGTERM. Pure: paths and a reader in.
import { basename, dirname, posix } from 'node:path';
import { isTestPath } from './ecosystems.mjs';

const NON_ROOT = /\brunAsNonRoot:\s*true\b|\brunAsUser:\s*([1-9]\d*)\b/;

// Dockerfile USER says nothing when the cluster sets the user, so manifests count as evidence.
export function podSecurity(relPaths, read) {
  const out = [];
  for (const p of relPaths.filter((x) => /\.ya?ml$/.test(x) && !isTestPath(x))) {
    // A commented-out `# runAsNonRoot: true` (helm create's default) is not enforcement.
    const i = (read(p) ?? '').split('\n').findIndex((l) => !l.trim().startsWith('#') && NON_ROOT.test(l));
    if (i >= 0) out.push({ path: p, line: i + 1 });
  }
  return out;
}

const SHELLS = new Set(['sh', 'bash']);
const MIGRATE = /\bmigrate (?:deploy|up)\b|\balembic upgrade\b|\bdb:migrate\b|\becto\.migrate\b|\bflyway migrate\b|\bknex migrate:latest\b|\bmanage\.py migrate\b/;

// Dev and test images are never the deployed process; DOP11 and DOP38 both skip them.
export const isDevDockerfile = (path) => /\.(dev|development|local|test)$/i.test(basename(path)) || dirname(path).split('/').some((s) => /^(dev|development|test)$/.test(s));

// The last non-comment line decides whether the script's final command replaces the shell.
function scriptExecs(text) {
  const last = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).pop();
  return /^exec\s/.test(last ?? '');
}

export function shellEntrypoints(dockerfiles, read) {
  const out = [];
  for (const d of dockerfiles) {
    // A dev image may migrate at start on purpose; only what ships counts.
    if (isDevDockerfile(d.path)) continue;
    const lines = (read(d.path) ?? '').split('\n');
    // The ENTRYPOINT is PID 1 and gets the CMD as arguments, so it wins over CMD.
    const last = (kw) => lines.findLastIndex((l) => new RegExp(`^\\s*${kw}\\s`, 'i').test(l));
    const at = last('ENTRYPOINT') >= 0 ? last('ENTRYPOINT') : last('CMD');
    if (at < 0) continue;
    const body = lines[at].replace(/^\s*(CMD|ENTRYPOINT)\s+/i, '').trim();
    let words;
    if (body.startsWith('[')) {
      try { words = JSON.parse(body).map(String); } catch { continue; }
      if (!SHELLS.has(basename(words[0] ?? ''))) {
        const sh = words[0] && [posix.normalize(posix.join(dirname(d.path), words[0])), posix.normalize(words[0])].find((p) => read(p) != null);
        if (sh && /^#!\s*\S*\/(?:env\s+)?(?:sh|bash|ash|dash)\b/.test(read(sh).split('\n')[0])) {
          out.push({ path: d.path, line: at + 1, script: sh, exec: scriptExecs(read(sh)), ...(MIGRATE.test(read(sh)) && { migrates: true }) });
          continue;
        }
        if (MIGRATE.test(words.join(' '))) out.push({ path: d.path, line: at + 1, script: null, exec: null, migrates: true });
        continue;
      }
    } else words = body.split(/\s+/);
    const viaShell = SHELLS.has(basename(words[0] ?? ''));
    if (viaShell) words = words.slice(1);
    const c = words.indexOf('-c');
    const name = viaShell && c < 0 ? words.find((w) => !w.startsWith('-')) : null;
    const rel = name ? [posix.normalize(posix.join(dirname(d.path), name)), posix.normalize(name)].find((p) => read(p) != null) ?? null : null;
    // A named script that cannot be found is unknown; everything else is judged by its own command text.
    const exec = rel ? scriptExecs(read(rel)) : name ? null : /^exec\s/.test(c >= 0 ? words.slice(c + 1).join(' ') : words.join(' '));
    const migrates = MIGRATE.test(words.join(' ')) || (rel != null && MIGRATE.test(read(rel)));
    out.push({ path: d.path, line: at + 1, script: rel, exec, ...(migrates && { migrates }) });
  }
  return out;
}
