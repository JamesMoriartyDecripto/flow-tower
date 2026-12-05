// Health facts that come from file paths, gRPC services and platform config rather than a route line. Pure: paths and a reader in.
import { healthTraits, FAIL_STATUS } from './detect-code.mjs';
import { isTestPath } from './ecosystems.mjs';

const NAMES = 'healthz|health|readyz|livez|ready|heartbeat|ping|status|up';
// Next.js app and pages routers, Remix flat and folder routes, SvelteKit server routes.
// `prefix` is the part of the served path the file name does not carry.
const FILE_ROUTES = [
  { re: new RegExp(`(?:^|/)app/api/(${NAMES})/route\\.(?:ts|js)$`), prefix: '/api/' },
  { re: new RegExp(`(?:^|/)pages/api/(${NAMES})\\.(?:ts|js)$`), prefix: '/api/' },
  { re: new RegExp(`(?:^|/)routes/api\\+/(${NAMES})\\.ts$`), prefix: '/api/' },
  { re: new RegExp(`(?:^|/)routes/api\\.(${NAMES})\\.ts$`), prefix: '/api/' },
  { re: new RegExp(`(?:^|/)routes/(${NAMES})/\\+server\\.(?:ts|js)$`), prefix: '/' },
];
const GRPC = /grpc\.health\.v1|grpc_health_probe|health\.NewServer\(/;
const SCANNED = /\.(?:go|py|js|ts|java|kt|ex|exs|rb|cs|ya?ml)$|(?:^|\/)(?:Dockerfile[^/]*|[^/]*\.Dockerfile)$/;
const PLATFORM = [
  { file: /(?:^|\/)render\.yaml$/, re: /healthCheckPath/, kind: 'render' },
  { file: /(?:^|\/)fly\.toml$/, re: /\[\[http_service\.checks\]\]|\[checks/, kind: 'fly' },
  { file: /\.ya?ml$/, re: /readinessProbe|livenessProbe/, kind: 'k8s' },
  { file: /(?:^|\/)(?:Dockerfile[^/]*|[^/]*\.Dockerfile)$/, re: /^\s*HEALTHCHECK\b/, kind: 'dockerfile' },
];

export function detectHealth(relPaths, read) {
  const health = [];
  const platformChecks = [];
  for (const p of relPaths) {
    const hit = FILE_ROUTES.map((f) => ({ name: f.re.exec(p)?.[1], prefix: f.prefix })).find((f) => f.name);
    if (hit) {
      const text = read(p) ?? '';
      const fail = text.split('\n').findIndex((l) => FAIL_STATUS.test(l));
      health.push({ path: p, line: fail >= 0 ? fail + 1 : 1, route: hit.prefix + hit.name, ...healthTraits(text) });
    }
    if (isTestPath(p)) continue;
    const plat = PLATFORM.filter((x) => x.file.test(p));
    if (!plat.length && !SCANNED.test(p)) continue;
    const lines = (read(p) ?? '').split('\n');
    lines.forEach((l, i) => {
      if (/^\s*(#|\/\/)/.test(l)) return;
      if (GRPC.test(l)) health.push({ path: p, line: i + 1, route: 'grpc.health.v1', failStatus: null, revision: false });
    });
    for (const x of plat) {
      const i = lines.findIndex((l) => x.re.test(l) && !/^\s*#/.test(l));
      if (i >= 0) platformChecks.push({ path: p, line: i + 1, kind: x.kind });
    }
  }
  return { health, platformChecks };
}
