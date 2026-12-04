// Facts from one source file. Line regexes are hints; a credential is recorded as path/line/kind, never its value.
const PLACEHOLDER = /\$\{|<|\$|\*\*\*|password/i;
const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0)$/i;
const IPV4 = /^\d+\.\d+\.\d+\.\d+$/;
// Config, not data: an IP literal, an internal service name (no dot) or an explicit port.
// Other public domain names are links in data and stay out of config.hardcoded.
const isHardcodedHost = (host, port) => !LOOPBACK.test(host) && (!!port || IPV4.test(host) || !host.includes('.'));
const RESERVED_HOST = /^(localhost|.*\.(invalid|test|example|localhost|local))$/i;
const HEALTH = /['"`]\/(healthz|health|readyz|ready|livez)\b/;
const FAIL_STATUS = /\.status\(503\)|status\(500\)|statusCode\s*=\s*503/;
const ENV_READ = /process\.env\.([A-Za-z_]\w*)|process\.env\[['"]([^'"]+)['"]\]|os\.environ\[['"]([^'"]+)['"]\]|os\.getenv\(['"]([^'"]+)['"]/g;

export function scanSource(relPath, text, { isTest }) {
  const lines = text.split('\n');
  const out = {
    uris: [], indexes: [], transactions: [], writeConcern: [], health: [], hardcoded: [], hosts: [], envReads: [],
    bootCheck: [], requestId: [], redaction: [], rateLimits: [], credentialLookups: [], shutdown: [],
    mcpDefaultScopes: [], mcpTransportAuth: [], mcpAudit: [],
  };
  // A degraded state answered with 200 is not a failure status, whatever else the file sets.
  const hasFail = FAIL_STATUS.test(text) && !(/['"]degraded['"]/.test(text) && !/503/.test(text));
  const hasRevision = /GIT_SHA|APP_VERSION|COMMIT|version/.test(text);
  const isMcp = /mcp/i.test(text);
  lines.forEach((l, i) => {
    const line = i + 1;
    const at = { path: relPath, line };
    const uri = /mongodb(\+srv)?:\/\/([^\s'"`]*)/.exec(l);
    if (uri) {
      const cred = /^([^:@/]+):([^@/]+)@/.exec(uri[2]);
      const credentials = !!cred && !PLACEHOLDER.test(cred[2]);
      out.uris.push({ ...at, credentials, tls: /(tls|ssl)=true/.test(uri[2]), srv: !!uri[1] });
      if (credentials && !isTest) out.hardcoded.push({ ...at, kind: 'mongo-uri' });
    }
    if (/createIndex\(|\.index\(|index:\s*true|@unique|@@index|@@unique/.test(l)) out.indexes.push(at);
    if (/startSession\(|withTransaction\(|\$transaction\(/.test(l)) out.transactions.push(at);
    if (/writeConcern|w:\s*['"]majority['"]|w=majority/.test(l)) out.writeConcern.push(at);
    const route = HEALTH.exec(l);
    // Only a route definition is a health fact; a skip-list that names the path is not.
    if (route && /\.get\(|\.route\(|router\.|app\./.test(l)) out.health.push({ ...at, route: '/' + route[1], failStatus: hasFail, revision: hasRevision });
    for (const m of l.matchAll(/https?:\/\/([a-z0-9][a-z0-9.-]*)(?::(\d+))?/gi)) {
      if (RESERVED_HOST.test(m[1])) continue; // RFC 2606 / 6761 names are never real hosts
      out.hosts.push(m[1]);
      if (isHardcodedHost(m[1], m[2]) && !isTest) out.hardcoded.push({ ...at, kind: 'host' });
    }
    for (const m of l.matchAll(ENV_READ)) out.envReads.push({ name: m[1] ?? m[2] ?? m[3] ?? m[4], ...at });
    const near = lines.slice(Math.max(0, i - 3), i + 4).join('\n');
    if ((/z\.object\(/.test(l) && /process\.env/.test(near)) || /requireEnv\(|requiredEnv|REQUIRED_ENV|assertEnv\(|getRequiredEnv\(/.test(l)
      || (/if\s*\(\s*!process\.env\./.test(l) && /\bthrow\b/.test(lines.slice(i, i + 4).join('\n')))) out.bootCheck.push(at);
    if (/x-request-id|correlationId|requestId/i.test(l)) out.requestId.push(at);
    if (/redact|sanitize/i.test(l) && /log|logger/i.test(near)) out.redaction.push(at);
    // Calls only: the word alone also appears in enums and strings.
    if (/[rR]ateLimit\(|slowDown\(|[lL]imiter\(|(?:app|router)\.use\(\s*\w*Limiter\b/.test(l)) out.rateLimits.push(at);
    if (/findMany\(/.test(l)) {
      const win = lines.slice(i, i + 26).join('\n');
      // The slow call must come after the loop starts; names like verifyRefreshToken or bcrypt.compare count.
      const loop = win.search(/\bfor\b|\.some\(|\.find\(|\.forEach\(/);
      if (loop >= 0 && /\w*(compare|verify)\w*\(/i.test(win.slice(loop))) out.credentialLookups.push(at);
    }
    if (/process\.(on|once)\(\s*['"]SIGTERM['"]/.test(l)) out.shutdown.push(at);
    if (/DEFAULT_SCOPES\s*=/.test(l)) out.mcpDefaultScopes.push({ ...at, write: /write/.test(l.split('=').slice(1).join('=')) });
    if (isMcp && /Authorization|Bearer/.test(l)) out.mcpTransportAuth.push(at);
    if (isMcp && /audit\w*\(/i.test(l)) out.mcpAudit.push(at);
  });
  return out;
}
