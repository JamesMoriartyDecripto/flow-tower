// SARIF reduced to { path, line, rule, level }: message text and snippets may quote secrets or code, so they are never read.
import { relative, isAbsolute } from 'node:path';

const toRelative = (uri, root) => {
  const p = decodeURIComponent(uri.replace(/^file:\/\//, ''));
  const rel = isAbsolute(p) ? relative(root, p) : p;
  return rel.replace(/\\/g, '/').replace(/^\.\//, '');
};

export function parseSarif(json, root) {
  const out = [];
  for (const run of json?.runs ?? []) {
    for (const r of run.results ?? []) {
      const loc = r.locations?.[0]?.physicalLocation;
      out.push({
        path: toRelative(loc?.artifactLocation?.uri ?? '', root),
        line: loc?.region?.startLine ?? 1,
        rule: r.ruleId ?? '',
        level: r.level ?? 'warning',
      });
    }
  }
  return out;
}
