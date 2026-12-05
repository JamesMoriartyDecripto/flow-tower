// Facts about process supervisors, runtime versions and deploy files. Pure: text in, facts out.
import { basename } from 'node:path';
import { ECOSYSTEMS } from './ecosystems.mjs';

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
    const autorestartOff = /["']?autorestart["']?\s*:\s*false/.test(joined);
    return {
      kind: 'pm2',
      path: relPath,
      line: start + 1,
      name: /name["']?\s*:\s*["'`]([^"'`]+)/.exec(lines[start])?.[1] ?? null,
      user: field(/["']?\b(?:user|uid)["']?\s*:\s*["'`]([^"'`]+)/),
      // pm2 caps restarts by default (max_restarts 16 within min_uptime), so only autorestart:false removes the limit.
      restartLimit: !autorestartOff,
      autorestartOff,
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
  const ci = relPaths.filter((p) => /^\.github\/workflows\/.+\.ya?ml$/.test(p) || /^\.github\/actions\/[^/]+\/action\.ya?ml$/.test(p) || p === '.gitlab-ci.yml');
  // Every version of one setup-action key in one file, with its line.
  const ciHits = (p, key) => (read(p) ?? '').split('\n').flatMap((l, i, all) => {
    const m = new RegExp(`${key.source}\\s*(.*?)\\s*(?:#.*)?$`).exec(l);
    if (!m) return [];
    const clean = (vs) => vs.map((v) => v.trim().replace(/^["']|["']$/g, '')).filter((v) => v && !v.includes('${{'));
    // A matrix list yields each version; expressions resolve only at run time.
    let vs;
    if (!m[1]) {
      const items = [];
      for (let j = i + 1; j < all.length && /^\s*-\s/.test(all[j]); j++) items.push(all[j].replace(/^\s*-\s+/, '').replace(/\s*#.*/, ''));
      vs = clean(items);
    } else vs = clean(m[1].replace(/^\[|\]$/g, '').split(','));
    return vs.map((version) => ({ version, path: p, line: i + 1, floor: /^[>^~]/.test(version) }));
  });
  const travis = relPaths.filter((p) => p === '.travis.yml');
  const nodeHits = [
    ...ci.flatMap((p) => ciHits(p, ECOSYSTEMS[0].ci[0])),
    ...travis.flatMap((p) => ciHits(p, /\bnode_js:/)),
  ];
  const ciVersions = nodeHits.map((h) => h.version);
  const ciPins = [
    ...ECOSYSTEMS.flatMap((e) => e.ci.flatMap((key) => ci.flatMap((p) => ciHits(p, key)
      .map((h) => ({ ecosystem: e.id, ...h }))))),
    ...nodeHits.filter((h) => h.path === '.travis.yml').map((h) => ({ ecosystem: 'node', ...h })),
  ];
  return { nvmrc, engines, ciVersions, pins: pins(read, relPaths), ciPins };
}

const IMAGES = {
  node: 'node', python: 'python', golang: 'go', ruby: 'ruby', 'eclipse-temurin': 'jvm', openjdk: 'jvm',
  elixir: 'elixir', php: 'php', 'mcr.microsoft.com/dotnet/aspnet': 'dotnet', rust: 'rust',
};

// Pins from the table's files, .tool-versions / mise.toml, and official Dockerfile base images.
function pins(read, relPaths) {
  const out = [];
  const at = (ecosystem, version, path, line, floor = false) => {
    if (version) out.push({ ecosystem, version, path, line, floor: floor || /^[>^~]/.test(version) });
  };
  for (const p of relPaths) {
    const base = basename(p);
    for (const e of ECOSYSTEMS) {
      for (const pin of e.pins) {
        if (pin.file !== base) continue;
        const lines = (read(p) ?? '').split('\n');
        if (pin.re) lines.forEach((l, i) => at(e.id, pin.re.exec(l)?.[1], p, i + 1, pin.floor));
        else at(e.id, lines[0].trim(), p, 1, pin.floor);
      }
      if (base !== '.tool-versions' && base !== 'mise.toml') continue;
      (read(p) ?? '').split('\n').forEach((l, i) => {
        const m = /^\s*["']?([\w-]+)["']?\s*(?:=\s*)?["']?\s*([\d][\w.]*)/.exec(l);
        if (m && e.tools.includes(m[1])) at(e.id, m[2], p, i + 1);
      });
    }
    if (/^Dockerfile|\.Dockerfile$/.test(base)) {
      (read(p) ?? '').split('\n').forEach((l, i) => {
        const m = /^\s*FROM\s+(?:--\S+\s+)?([^\s:@]+)(?::v?(\d+(?:\.\d+)*))?/i.exec(l);
        if (m && IMAGES[m[1]] && m[2]) at(IMAGES[m[1]], m[2], p, i + 1);
      });
    }
  }
  return out;
}

export function deployFiles(relPaths, read) {
  const docs = relPaths.filter((p) => /\.md$/i.test(p));
  // A tutorial for deploying or installing explains the tool; it does not record the team's go/no-go or rollback.
  const guides = docs.filter((p) => /^readme/i.test(basename(p)) || (/^deploy[^/]*\.md$/i.test(basename(p)) && !/runbook|rollback|restore/i.test(basename(p))));
  const runbooks = docs.filter((p) => !guides.includes(p)
    && (p.split('/').slice(0, -1).some((d) => /^(runbooks?|ops|playbooks)$/i.test(d)) || /runbook|rollback|restore/i.test(basename(p))));
  const scripts = relPaths.filter((p) => /^deploy[^/]*\.sh$/.test(basename(p)) || /(^|\/)scripts\/deploy[^/]*$/.test(p));
  // An image pushed with the commit or release tag is a tag per deploy too.
  const REV = /github\.sha|GITHUB_SHA|github\.ref_name|CI_COMMIT_SHA|CI_COMMIT_TAG/;
  const imageTagged = relPaths.filter((p) => /^\.github\/workflows\/[^/]+\.ya?ml$|^\.gitlab-ci\.yml$/.test(p)).some((p) => {
    const lines = (read(p) ?? '').split('\n');
    return lines.some((l, i) => {
      if (/docker\s+(?:tag|push)\b/.test(l)) return REV.test(l);
      const m = /^(\s*)(?:-\s*)?tags:/.exec(l);
      if (!m || !/docker\/build-push-action/.test(lines.slice(Math.max(0, i - 12), i).join('\n'))) return false;
      const rest = lines.slice(i + 1).findIndex((x) => x.trim() && x.length - x.trimStart().length <= m[1].length);
      return REV.test([l, ...lines.slice(i + 1, rest < 0 ? undefined : i + 1 + rest)].join('\n'));
    });
  });
  const tags = imageTagged || scripts.some((p) => /git\s+tag\b|git\s+checkout\s+"?\$\{?\w*tag\w*/i.test(read(p) ?? ''));
  return { runbooks, guides, scripts, tags };
}
