// Predicates for process supervision and runtime versions, split from checks-rules.mjs for size.
const fail = (...evidence) => ({ status: 'fail', evidence });
const open = (note) => ({ status: 'open', evidence: [{ note }] });
const found = (hit, note) => ({ status: 'pass', evidence: [{ path: hit.path, line: hit.line, note }] });
const major = (v) => {
  const m = /^\D*(\d+)/.exec(v ?? '');
  return m ? Number(m[1]) : null;
};

export const RUNTIME_PREDICATES = {
  DOP11: (repo, found_) => {
    const bad = [];
    for (const s of repo.supervisor) {
      const at = { path: s.path, line: s.line };
      if ((!s.user && !s.userUnit) || s.user === 'root') bad.push({ ...at, note: 'runs as root' });
      if (!s.restartLimit) bad.push({ ...at, note: 'no restart limit' });
      for (const h of s.homePaths) bad.push({ ...h, note: 'path into another home' });
    }
    for (const d of repo.dockerfiles) {
      if (!d.user || d.user === 'root') bad.push({ path: d.path, line: d.userLine ?? 1, note: 'container runs as root' });
      for (const f of d.from) if (f.pinned === 'none') bad.push({ path: d.path, line: f.line, note: 'base image not pinned' });
      if (d.stages < 2) bad.push({ path: d.path, note: 'single-stage build' });
    }
    for (const f of found_(repo, 'hadolint')) if (f.level === 'error') bad.push({ path: f.path, line: f.line, note: `hadolint ${f.rule}` });
    if (bad.length) return fail(...bad);
    return repo.supervisor.length || repo.dockerfiles.length ? { status: 'pass', evidence: [{ note: 'unprivileged and supervised' }] } : open('no supervisor or Dockerfile found');
  },
  DOP35: (repo) => (repo.logging.libs.length && repo.supervisor.some((s) => s.logRotation) ? { status: 'pass', evidence: [{ note: 'structured logger and rotation' }] } : open('no structured logger or rotation seen')),
  DOP38: (repo) => {
    if (!repo.shutdown.length) return fail({ note: 'no SIGTERM handler' });
    const r = found(repo.shutdown[0], repo.supervisor.some((s) => s.stopTimeout) ? 'SIGTERM handler and stop timeout' : 'SIGTERM handler');
    if (!repo.supervisor.some((s) => s.stopTimeout)) r.evidence.push({ note: 'no stop timeout set' });
    return r;
  },
  DOP39: (repo) => {
    const r = repo.runtime;
    const floor = /^\s*>=\s*v?(\d+)/.exec(r.engines ?? '');
    const stated = [...(r.nvmrc ? [r.nvmrc] : []), ...r.ciVersions].filter((v) => major(v) !== null);
    const bad = [];
    if (floor) {
      for (const v of stated) if (major(v) > Number(floor[1])) bad.push({ note: `engines ${r.engines} is below ${v}` });
    }
    const ci = r.ciVersions.filter((v) => major(v) !== null);
    if (ci.length) {
      for (const s of repo.supervisor) {
        if (s.nodeVersion && !ci.some((v) => major(v) === major(s.nodeVersion))) bad.push({ path: s.path, line: s.line, note: `supervisor node ${s.nodeVersion} differs from CI ${ci.join(', ')}` });
      }
    }
    if (bad.length) return fail(...bad);
    return r.nvmrc || r.engines || r.ciVersions.length ? open('a version is stated; agreement with the hosts is the expert\'s call') : open('no runtime version stated');
  },
};
