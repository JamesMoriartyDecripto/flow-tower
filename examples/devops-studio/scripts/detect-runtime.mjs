// Facts about process supervisors, runtime versions and deploy files. Pure: text in, facts out.
import { basename } from 'node:path';

const HOME = /\/(?:root|home)\//;
const NODE_VERSION = /\bv(\d+\.\d+\.\d+)\b/;

export function parsePm2(relPath, text) {
  const lines = text.split('\n');
  const starts = [];
  lines.forEach((l, i) => {
    if (/["']?\bname["']?\s*:\s*["'`]/.test(l)) starts.push(i);
  });
  return starts.map((start, n) => {
    const block = lines.slice(start, starts[n + 1] ?? lines.length);
    const joined = block.join('\n');
    const field = (re) => re.exec(joined)?.[1] ?? null;
    return {
      kind: 'pm2',
      path: relPath,
      line: start + 1,
      name: /name["']?\s*:\s*["'`]([^"'`]+)/.exec(lines[start])?.[1] ?? null,
      user: field(/["']?\b(?:user|uid)["']?\s*:\s*["'`]([^"'`]+)/),
      restartLimit: /\b(?:max_restarts|min_uptime)\b/.test(joined),
      stopTimeout: field(/\bkill_timeout["']?\s*:\s*["'`]?([\w.]+)/),
      // pm2 rotates logs only through the pm2-logrotate module, which the repo cannot show.
      logRotation: false,
      hardening: [],
      homePaths: block.flatMap((l, i) =>
        /["'`]\/(?:root|home)\//.test(l) ? [{ path: relPath, line: start + i + 1 }] : []),
      nodeVersion: null,
      userUnit: false,
    };
  });
}

export function parseSystemdUnit(relPath, text) {
  const lines = text.split('\n');
  const val = (key) => new RegExp(`^\\s*${key}\\s*=\\s*(.+?)\\s*$`, 'm').exec(text)?.[1] ?? null;
  const set = (key) => val(key) !== null;
  const nodeLine = lines.find((l) => /\bnode\b/i.test(l) && NODE_VERSION.test(l));
  const homeKeys = /^\s*(?:ExecStart|WorkingDirectory|EnvironmentFile)\s*=/;
  return {
    kind: 'systemd',
    path: relPath,
    line: 1,
    name: basename(relPath),
    user: val('User'),
    // WantedBy=default.target without User= is a user unit: it runs as its owner, not root.
    userUnit: val('User') === null && /^\s*WantedBy\s*=\s*default\.target\s*$/m.test(text),
    restartLimit: set('StartLimitBurst') || set('StartLimitIntervalSec'),
    stopTimeout: val('TimeoutStopSec'),
    // Without file output the unit logs to journald, which rotates.
    logRotation: !/^\s*StandardOutput\s*=\s*(file|append):/m.test(text),
    hardening: ['NoNewPrivileges', 'PrivateTmp', 'ProtectSystem', 'ProtectHome', 'MemoryMax', 'UMask'].filter(set),
    // A user unit (no User=) runs as its owner, so its own home is not another one.
    homePaths: val('User') === null ? [] : lines.flatMap((l, i) => (homeKeys.test(l) && HOME.test(l) ? [{ path: relPath, line: i + 1 }] : [])),
    nodeVersion: nodeLine ? NODE_VERSION.exec(nodeLine)[1] : null,
  };
}

// relPaths lets us find the CI files; read alone cannot list them.
export function runtimeVersions(read, relPaths = []) {
  const nvmrc = (read('.nvmrc') ?? read('.node-version'))?.trim() || null;
  let engines = null;
  try { engines = JSON.parse(read('package.json') ?? '').engines?.node ?? null; } catch { /* no manifest */ }
  const ci = relPaths.filter((p) => /^\.github\/workflows\/.+\.ya?ml$/.test(p) || p === '.gitlab-ci.yml');
  const ciVersions = ci.flatMap((p) => (read(p) ?? '').split('\n').flatMap((l, i, all) => {
    const m = /\bnode-version:\s*(.*?)\s*(?:#.*)?$/.exec(l);
    if (!m) return [];
    // A matrix list yields each version; expressions resolve only at run time.
    if (!m[1]) {
      const items = [];
      for (let j = i + 1; j < all.length && /^\s*-\s/.test(all[j]); j++) items.push(all[j].replace(/^\s*-\s+/, '').replace(/\s*#.*/, ''));
      return items.map((v) => v.trim().replace(/^["']|["']$/g, '')).filter((v) => v && !v.includes('${{'));
    }
    return m[1].replace(/^\[|\]$/g, '').split(',').map((v) => v.trim().replace(/^["']|["']$/g, ''))
      .filter((v) => v && !v.includes('${{'));
  }));
  return { nvmrc, engines, ciVersions };
}

export function deployFiles(relPaths, read) {
  const words = /deploy|rollback|restore|runbook/i;
  const runbooks = relPaths.filter((p) => {
    if (!/\.md$/i.test(p)) return false;
    if (words.test(basename(p))) return true;
    return words.test((read(p) ?? '').split('\n').find((l) => /^#\s/.test(l)) ?? '');
  });
  const scripts = relPaths.filter((p) => /^deploy[^/]*\.sh$/.test(basename(p)) || /(^|\/)scripts\/deploy[^/]*$/.test(p));
  const tags = scripts.some((p) => /git\s+tag\b|git\s+checkout\s+"?\$\{?\w*tag\w*/i.test(read(p) ?? ''));
  return { runbooks, scripts, tags };
}
