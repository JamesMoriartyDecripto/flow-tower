// Health facts that come from file paths, gRPC services and platform config rather than a route line. Pure: paths and a reader in.
import { healthTraits } from './detect-code.mjs';
import { isTestPath } from './ecosystems.mjs';

const NAMES = 'healthz|health|readyz|livez|ready|heartbeat|ping|status|up';
// Next.js app and pages routers, Remix flat and folder routes, SvelteKit server routes.
const FILE_ROUTES = [
  new RegExp(`(?:^|/)app/api/(${NAMES})/route\\.(?:ts|js)$`),
  new RegExp(`(?:^|/)pages/api/(${NAMES})\\.(?:ts|js)$`),
  new RegExp(`(?:^|/)routes/api\\+/(${NAMES})\\.ts$`),
  new RegExp(`(?:^|/)routes/api\\.(${NAMES})\\.ts$`),
  new RegExp(`(?:^|/)routes/(${NAMES})/\\+server\\.(?:ts|js)$`),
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
    const name = FILE_ROUTES.map((re) => re.exec(p)?.[1]).find(Boolean);
    if (name) health.push({ path: p, line: 1, route: '/' + name, ...healthTraits(read(p) ?? '') });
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
