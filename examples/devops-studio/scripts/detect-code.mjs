// Facts from one source file. Line regexes are hints; a credential is recorded as path/line/kind, never its value.
const PLACEHOLDER = /\$\{|<|\$|\*\*\*|password/i;
const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0)$/i;
const IPV4 = /^\d+\.\d+\.\d+\.\d+$/;
// Config, not data: an IP literal, an internal service name (no dot) or an explicit port.
// Other public domain names are links in data and stay out of config.hardcoded.
const isHardcodedHost = (host, port) => !LOOPBACK.test(host) && (!!port || IPV4.test(host) || !host.includes('.'));
const RESERVED_HOST = /^(localhost|.*\.(invalid|test|example|localhost|local))$/i;
// status, up and ping are common path prefixes (/status/:jobId), so they count only as the whole path.
const NAMES = '(?:healthz|health|readyz|livez|ready|heartbeat)\\b|(?:ping|status|up)(?=\\/?[\'"`])';
// Group 1 is the literal path as written, router prefix included.
const HEALTH = new RegExp(`['"\`](\\/(?:[\\w.:{}-]+\\/)*(?:${NAMES})[^'"\`]*)`);
// Django urlconf paths have no leading slash.
const HEALTH_DJANGO = new RegExp(`\\bpath\\(\\s*['"](${NAMES})`);
const CLIENT_CALL = /\b(?:api|axios|fetch|http|https|client)\.get\(|\bfetch\(/;
const ROUTE_LINE = /\.get\(|\.route\(|router\.|app\.|^\s*(?:get|match|forward)\s+['"]|HandleFunc\(/;
const ENV_DESTRUCTURE = /(?:const|let|var)\s*\{([^}]*)\}\s*=\s*process\.env\b/;
const BOOT_SCHEMA = /\.validate\(process\.env\)|cleanEnv\(|\.parse\(process\.env\)|convict\(/;
const RATE_CALL = /\b(\w*(?:[rR]ateLimit|[lL]imiter)|slowDown|RateLimit\.check\w*|check_rate|rate_limit)\(/g;
// A limiter whose line, or the one before it, tests the environment runs in some environments only.
const ENV_GATE = /\bNODE_ENV\b|app\.get\(\s*['"]env['"]\s*\)|Rails\.env/;
const SSL_MODE = /\bsslmode\b['"]?\s*[=:]\s*['"]?([a-z-]+)/i;
const VALIDATES_ENV = /\b(?:validate|parse|safeParse)\(\s*process\.env\b/;
const RATE_MOUNT = /(?:app|router)\.use\(\s*(?:['"][^'"]*['"]\s*,\s*)?\w*Limiter\b|@limiter\.limit\(|Hammer\.check_rate\(|PlugAttack|Rack::Attack/;
const RATE_DECLARATION = /\bfunction\b|\bdef\s|\bconst\s+\w+\s*=\s*(?:async\s*)?\(/;
export const FAIL_STATUS = /\bstatus(?:_code|Code)?\b[^\n]{0,40}?\b5\d\d\b|HTTP_50\d|SERVICE_UNAVAILABLE|:service_unavailable|abort\(\s*50\d|http\.Status(?:ServiceUnavailable|InternalServerError)/;
// A route line that names a handler defined elsewhere says nothing about its status.
const DELEGATED = /^\s*(?:get|match)\s+['"][^'"]*['"]\s*,\s*[A-Z][\w.]*\s*,\s*:\w+|\bto:\s*['"]\w+#\w+|\bpath\(\s*['"][^'"]*['"]\s*,\s*[\w.]+\s*[,)]/;
const ROUTER_FILE = /(?:^|\/)(?:router|routes|urls)\.\w+$/;
const ENV_READ = /process\.env\.([A-Za-z_]\w*)|process\.env\[['"]([^'"]+)['"]\]|os\.environ\[['"]([^'"]+)['"]\]|os\.getenv\(['"]([^'"]+)['"]|os\.Getenv\("([^"]+)"\)|ENV(?:\[|\.fetch\()\s*["']([^"']+)["']|System\.getenv\("([^"]+)"\)|\b(?:env|getenv)\('([^']+)'|Environment\.GetEnvironmentVariable\("([^"]+)"\)|os\.environ\.get\(['"]([^'"]+)['"]/g;
const INDEX = /createIndex\(|\.index\(|unique:\s*true|@unique|@@index|@@unique|CREATE (?:UNIQUE )?INDEX|create (?:unique )?index|op\.create_index\(|index=True|\bIndex\(|db_index=True|indexes = \[|add_index|create (?:unique_)?index\(|unique=True/;
const TRANSACTION = /startSession\(|withTransaction\(|\$transaction\(|session\.begin\(\)|transaction\.atomic|@Transactional|\.transaction do|Repo\.transaction\(|BeginTx\(|DB::transaction\(|\bBEGIN(?:;|\s+(?:TRANSACTION|WORK|ISOLATION)\b)|session\.commit\(\)|with\s+\w*\.?session\.begin\(|\.transaction\(|[rR]unTransaction\(/;
const SIGTERM = /process\.(?:on|once)\(\s*['"]SIGTERM['"]|signal\.signal\(signal\.SIGTERM|add_signal_handler\(signal\.SIGTERM|addShutdownHook\(|ApplicationStopping|trap\(?\s*['"]TERM['"]/;

// A degraded state answered with 200 is not a failure status, whatever else the file sets.
export const healthTraits = (text) => ({
  failStatus: FAIL_STATUS.test(text) && !(/['"]degraded['"]/.test(text) && !/503/.test(text)),
  revision: /GIT_SHA|APP_VERSION|COMMIT|version/.test(text),
});

// Env reads a line regex cannot see: pydantic settings fields, and the keys of a Joi/zod schema that validates process.env.
function schemaEnvReads(lines, text, relPath) {
  const out = [];
  lines.forEach((l, i) => {
    if (/^class\s+\w+\([^)]*\bBaseSettings\b[^)]*\):/.test(l)) {
      let indent = null;
      for (let j = i + 1; j < lines.length && (!lines[j].trim() || /^\s/.test(lines[j])); j++) {
        const f = /^(\s+)([A-Za-z]\w*)\s*:\s*[^\s=]/.exec(lines[j]);
        if (!f || f[2] === 'model_config') continue;
        indent ??= f[1].length;
        if (f[1].length === indent) out.push({ name: f[2].toUpperCase(), path: relPath, line: j + 1 });
      }
    }
    if (!VALIDATES_ENV.test(text) || !/\b(?:Joi|z)\.object\(\s*\{/.test(l)) return;
    for (let j = i; j < Math.min(lines.length, i + 60); j++) {
      const row = j === i ? l.slice(l.indexOf('{') + 1) : lines[j];
      for (const m of row.matchAll(/(?:^|[{,])\s*([A-Z][A-Z0-9_]*)\s*:/g)) out.push({ name: m[1], path: relPath, line: j + 1 });
      if (/\}\s*\)/.test(row) && (j === i || /^\s*\}/.test(row))) break;
    }
  });
  return out;
}

export function scanSource(relPath, rawText, { isTest }) {
  // Blank comment lines (keeping numbering) so commented-out code is not a fact.
  // `#` opens a comment only in some languages (JS private members start with it); block comments span lines.
  const ext = relPath.split('.').pop().toLowerCase();
  const hashComments = ['py', 'rb', 'ex', 'exs', 'sh', 'yaml', 'yml'].includes(ext);
  const blockComments = ['js', 'ts', 'java', 'go', 'cs', 'php', 'kt', 'scala', 'rs'].includes(ext);
  let inBlock = false;
  const lines = rawText.split('\n').map((l) => {
    if (inBlock) {
      if (l.includes('*/')) inBlock = false;
      return '';
    }
    if (blockComments && /^\s*\/\*/.test(l)) {
      inBlock = !l.includes('*/', l.indexOf('/*') + 2);
      return '';
    }
    return /^\s*(\/\/|--|\*|\/\*)/.test(l) || (hashComments && /^\s*#/.test(l)) ? '' : l;
  });
  const text = lines.join('\n');
  const out = {
    uris: [], indexes: [], transactions: [], writeConcern: [], health: [], hardcoded: [], hosts: [], envReads: [],
    bootCheck: [], requestId: [], redaction: [], rateLimits: [], credentialLookups: [], shutdown: [],
    mcpDefaultScopes: [], mcpTransportAuth: [], mcpAudit: [],
  };
  const traits = healthTraits(text);
  // Mongoose declares indexes with `index: true`; React Router uses the same key for routes.
  const isMongoose = /Schema\(|mongoose/.test(text);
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
    if (INDEX.test(l) || (isMongoose && /index:\s*true/.test(l))) out.indexes.push(at);
    if (TRANSACTION.test(l)) out.transactions.push(at);
    if (/writeConcern|w:\s*['"]majority['"]|w=majority/.test(l)) out.writeConcern.push(at);
    const route = HEALTH_DJANGO.exec(l) ?? (ROUTE_LINE.test(l) && !CLIENT_CALL.test(l) ? HEALTH.exec(l) : null);
    // Only a route definition is a health fact; a skip-list that names the path is not.
    if (route) {
      const elsewhere = DELEGATED.test(l) || ROUTER_FILE.test(relPath);
      out.health.push({ ...at, route: route[1].startsWith('/') ? route[1] : '/' + route[1], ...traits, failStatus: elsewhere ? null : traits.failStatus });
    }
    for (const m of l.matchAll(/https?:\/\/([a-z0-9][a-z0-9.-]*)(?::(\d+))?/gi)) {
      if (RESERVED_HOST.test(m[1])) continue; // RFC 2606 / 6761 names are never real hosts
      out.hosts.push(m[1]);
      if (isHardcodedHost(m[1], m[2]) && !isTest) out.hardcoded.push({ ...at, kind: 'host' });
    }
    for (const m of l.matchAll(ENV_READ)) out.envReads.push({ name: m.slice(1).find(Boolean), ...at });
    for (const part of ENV_DESTRUCTURE.exec(l)?.[1].split(',') ?? []) {
      const name = part.split(/[:=]/)[0].trim();
      if (name && !name.startsWith('...')) out.envReads.push({ name, ...at });
    }
    const near = lines.slice(Math.max(0, i - 3), i + 4).join('\n');
    if ((/z\.object\(/.test(l) && /process\.env/.test(near)) || BOOT_SCHEMA.test(l) || /^(?=\S)[^\n]*?\b(?:requireEnv|required_env)\(/.test(l) || /requiredEnv|REQUIRED_ENV|assertEnv\(|getRequiredEnv\(/.test(l)
      || (/if\s*\(\s*!process\.env\./.test(l) && /\bthrow\b/.test(lines.slice(i, i + 4).join('\n')))
      || /class\s+\w+\(BaseSettings\)/.test(l) || /ENV\.fetch\(\s*["'][^"']+["']\s*\)/.test(l)
      || (/@ConfigurationProperties/.test(l) && /@Validated/.test(text)) || (/required:"true"/.test(l) && /envconfig/.test(text))) out.bootCheck.push(at);
    if (/x-request-id|correlationId|requestId/i.test(l)) out.requestId.push(at);
    if (/redact|sanitize/i.test(l) && /log|logger/i.test(near)) out.redaction.push(at);
    // Calls and mounts only: enums, strings, declarations and reset/clear helpers are not limiters.
    if (RATE_MOUNT.test(l) || (!RATE_DECLARATION.test(l) && [...l.matchAll(RATE_CALL)].some((m) => !/reset|clear/i.test(m[1])))) {
      out.rateLimits.push({ ...at, ...(ENV_GATE.test(l) || ENV_GATE.test(lines[i - 1] ?? '') ? { gated: true } : {}) });
    }
    const ssl = SSL_MODE.exec(l);
    // Rides on `uris` (the only connection-string fact that reaches facts.json); DOP21 reads `sslmode`.
    if (ssl) out.uris.push({ ...at, credentials: false, tls: false, srv: false, sslmode: ssl[1].toLowerCase() });
    else if (/\bsslaccept=strict\b/.test(l)) out.uris.push({ ...at, credentials: false, tls: false, srv: false, sslmode: 'verify-full' });
    if (/findMany\(/.test(l)) {
      const win = lines.slice(i, i + 26).join('\n');
      // The slow call must come after the loop starts; names like verifyRefreshToken or bcrypt.compare count.
      const loop = win.search(/\bfor\b|\.some\(|\.find\(|\.forEach\(/);
      if (loop >= 0 && /\w*(compare|verify)\w*\(/i.test(win.slice(loop))) out.credentialLookups.push(at);
    }
    // Go drains through a Notify channel only when the same file also shuts a server down.
    if (SIGTERM.test(l) || (/signal\.Notify(?:Context)?\(/.test(l) && /\.Shutdown\(/.test(text))) out.shutdown.push({ ...at, via: 'handler' });
    if (/DEFAULT_SCOPES\s*=/.test(l)) out.mcpDefaultScopes.push({ ...at, write: /write/.test(l.split('=').slice(1).join('=')) });
    if (isMcp && /Authorization|Bearer/.test(l)) out.mcpTransportAuth.push(at);
    if (isMcp && /audit\w*\(/i.test(l)) out.mcpAudit.push(at);
  });
  out.envReads.push(...schemaEnvReads(lines, text, relPath));
  return out;
}
