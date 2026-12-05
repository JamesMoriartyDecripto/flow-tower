// Predicates for process supervision and runtime versions, split from checks-rules.mjs for size.
import { isTestPath } from './ecosystems.mjs';
import { isDevDockerfile } from './detect-container.mjs';
const fail = (...evidence) => ({ status: 'fail', evidence });
const open = (note) => ({ status: 'open', evidence: [{ note }] });
const found = (hit, note) => ({ status: 'pass', evidence: [{ path: hit.path, line: hit.line, note }] });
const major = (v) => {
  const m = /^\D*(\d+)/.exec(v ?? '');
  return m ? Number(m[1]) : null;
};

const MAJOR_ONLY = new Set(['node', 'jvm', 'dotnet']);

export const RUNTIME_PREDICATES = {
  DOP11: (repo, found_) => {
    const bad = [];
    const notes = [];
    let inherited = false;
    const pod = repo.podSecurity ?? [];
    for (const s of repo.supervisor) {
      const at = { path: s.path, line: s.line };
      const pm2 = s.kind === 'pm2';
      if ((!s.user && !s.userUnit && !pm2) || s.user === 'root') bad.push({ ...at, note: 'runs as root' });
      else if (pm2 && !s.user) {
        notes.push({ ...at, note: 'pm2 runs as the user who starts it: check it is not root' });
        // Nothing verified the user, so the expert confirms it.
        inherited = true;
      }
      if (!s.restartLimit) bad.push({ ...at, note: s.autorestartOff ? 'autorestart disabled' : 'no restart limit' });
      else if (pm2) notes.push({ ...at, note: 'pm2 stops after 16 quick crashes by default: alert on errored' });
      for (const h of s.homePaths) bad.push({ ...h, note: 'path into another home' });
    }
    let podNoted = false;
    const judgedFiles = repo.dockerfiles.filter((x) => !x.test && !isDevDockerfile(x.path));
    const judged = judgedFiles.length > 0;
    for (const d of judgedFiles) {
      if (!d.user && pod.length) {
        // The same manifest line proves every image; cite it once per repo.
        if (!podNoted) notes.push({ ...pod[0], note: 'image has no USER; manifests enforce non-root' });
        podNoted = true;
        // No manifest is tied to this image, so the expert confirms it.
        inherited = true;
      } else if (!d.user && d.inherits) {
        notes.push({ path: d.path, line: d.from.at(-1)?.line, note: `inherits USER from ${d.inherits}: to verify` });
        inherited = true;
      } else if (!d.user || d.user === 'root') bad.push({ path: d.path, line: d.userLine ?? d.from.at(-1)?.line, note: 'container runs as root' });
      for (const f of d.from) if (f.pinned === 'none') bad.push({ path: d.path, line: f.line, note: 'base image not pinned' });
      // Single-stage is neither unprivileged nor supervised: a note, not a failure.
      if (d.stages < 2 && !d.inherits) notes.push({ path: d.path, line: d.from[0]?.line, note: 'single-stage build' });
    }
    for (const f of found_(repo, 'hadolint')) if (f.level === 'error') bad.push({ path: f.path, line: f.line, note: `hadolint ${f.rule}` });
    if (bad.length) return fail(...bad, ...notes);
    if (inherited) return { status: 'open', evidence: notes };
    if (repo.supervisor.length || judged) return { status: 'pass', evidence: [{ note: repo.supervisor.length ? 'unprivileged and supervised' : 'unprivileged image' }, ...notes] };
    return repo.dockerfiles.length ? { status: 'n/a', evidence: [{ note: 'only dev images' }] } : open('no supervisor or Dockerfile found');
  },
  DOP35: (repo) => (repo.logging.libs.length && repo.supervisor.some((s) => s.logRotation) ? { status: 'pass', evidence: [{ note: 'structured logger and rotation' }] } : open(`no ${[repo.logging.libs.length ? '' : 'structured logger', repo.supervisor.some((s) => s.logRotation) ? '' : 'rotation'].filter(Boolean).join(' or ')} seen`)),
  DOP38: (repo) => {
    // Dev and test images are never the deployed process, so their entrypoints say nothing (as in DOP11).
    const skipped = new Set(repo.dockerfiles.filter((d) => d.test || isDevDockerfile(d.path) || isTestPath(d.path)).map((d) => d.path));
    const noFwd = (repo.shellEntrypoints ?? []).filter((e) => e.exec === false && !skipped.has(e.path))
      .map((e) => ({ path: e.path, line: e.line, note: 'the shell is PID 1 and does not forward SIGTERM: `exec` the app' }));
    const unread = (repo.shellEntrypoints ?? []).filter((e) => e.exec === null && !skipped.has(e.path))
      .map((e) => ({ path: e.path, line: e.line, note: 'entrypoint script not read: check it forwards SIGTERM' }));
    const bad = [...noFwd, ...(repo.shutdown.length ? [] : [{ note: 'no SIGTERM handler' }])];
    if (bad.length) return fail(...bad);
    const k8s = repo.iac.find((i) => i.terminationGrace);
    const timeout = repo.supervisor.some((s) => s.stopTimeout) || !!k8s;
    const via = repo.shutdown[0].via ?? 'handler';
    const r = found(repo.shutdown[0], timeout ? `SIGTERM handled by ${via} and stop timeout` : `SIGTERM handled by ${via}`);
    if (!timeout) r.evidence.push({ note: 'no stop timeout set' });
    r.evidence.push(...unread);
    return r;
  },
  DOP39: (repo) => {
    const r = repo.runtime;
    const floor = /^\s*>=\s*v?(\d+)/.exec(r.engines ?? '');
    const stated = [...(r.nvmrc ? [r.nvmrc] : []), ...r.ciVersions].filter((v) => major(v) !== null);
    const bad = [];
    if (floor && stated.length) {
      // The floor is the oldest Node a host may run, so it must not be older than the oldest version tested.
      const lowest = Math.min(...stated.map((v) => major(v)));
      if (lowest > Number(floor[1])) bad.push({ note: `engines ${r.engines} allows Node ${floor[1]} while the oldest version tested is ${lowest}: raise the floor` });
    }
    const ci = r.ciVersions.filter((v) => major(v) !== null);
    if (ci.length) {
      for (const s of repo.supervisor) {
        if (s.nodeVersion && !ci.some((v) => major(v) === major(s.nodeVersion))) bad.push({ path: s.path, line: s.line, note: `supervisor node ${s.nodeVersion} differs from CI ${ci.join(', ')}` });
      }
    }
    // Two stated versions of one runtime must agree on major.minor (major only where minors are not pinned).
    // A CI matrix may test several versions: CI pins need not agree, but each code pin must be one of them.
    const all = [...(r.pins ?? []), ...(r.ciPins ?? [])];
    for (const eco of new Set(all.map((s) => s.ecosystem))) {
      const key = (v) => (MAJOR_ONLY.has(eco) ? String(major(v)) : /^\D*(\d+(?:\.\d+)?)/.exec(v)?.[1] ?? null);
      const usable = (list) => list.filter((s) => s.ecosystem === eco && !s.floor && key(s.version) !== null);
      const pins = usable(r.pins ?? []);
      const cis = usable(r.ciPins ?? []);
      const vs = [...pins, ...cis];
      const first = pins[0];
      const other = first && pins.find((s) => key(s.version) !== key(first.version));
      if (other) bad.push({ path: first.path, line: first.line, note: `${eco} ${first.version} differs from ${other.version}` }, { path: other.path, line: other.line, note: `${eco} ${other.version}` });
      else if (cis.length) {
        const missing = pins.find((p) => !cis.some((c) => key(c.version) === key(p.version)));
        if (missing) bad.push({ path: missing.path, line: missing.line, note: `${eco} ${missing.version} is not among the versions CI tests (${cis.map((c) => c.version).join(', ')})` }, ...cis.map((c) => ({ path: c.path, line: c.line, note: `${eco} ${c.version} in CI` })));
      }
      // A floor is a minimum: it fails only when a version that runs is below it.
      const num = (v) => (key(v) ?? '0').split('.').map(Number);
      const below = (a, b) => a[0] < b[0] || (a[0] === b[0] && (a[1] ?? 0) < (b[1] ?? 0));
      for (const f of all.filter((s) => s.ecosystem === eco && s.floor && key(s.version) !== null)) {
        const run = vs.find((s) => below(num(s.version), num(f.version)));
        if (run) bad.push({ path: f.path, line: f.line, note: `${eco} ${f.version} is above ${run.version}` }, { path: run.path, line: run.line, note: `${eco} ${run.version}` });
      }
    }
    if (bad.length) return fail(...bad);
    if (all.length) return open('a version is stated; agreement with the hosts is the expert\'s call');
    return r.nvmrc || r.engines || r.ciVersions.length ? open('a version is stated; agreement with the hosts is the expert\'s call') : open('no runtime version stated');
  },
};
