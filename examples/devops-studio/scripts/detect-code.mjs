// Facts from one source file. Line regexes are hints; a credential is recorded as path/line/kind, never its value.
// Anchored: a real password may hold `$`, `<` or the word "password"; only a whole-value placeholder is exempt.
const PLACEHOLDER = /^(\$\{[^}]*\}|\$\w+|%\w+%|\{\{[^{}]*\}\}|<[^<>]+>|\*{3,}|x{3,}|password|pass|pwd|secret|changeme|example)$/i;
const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0)$/i;
const IPV4 = /^\d+\.\d+\.\d+\.\d+$/;
// Config, not data: an IP literal, an internal service name (no dot) or an explicit port.
// Other public domain names are links in data and stay out of config.hardcoded.
const isHardcodedHost = (host, port) => !LOOPBACK.test(host) && (!!port || IPV4.test(host) || !host.includes('.'));
const RESERVED_HOST = /^(localhost|.*\.(invalid|test|example|localhost|local))$/i;
// status, up and ping are common segments (/orders/:id/status), so they count only as the whole path or /api/<name>.
const HEALTH_SEGMENT = /^(?:health|healthz|healthcheck|health-check|readyz|livez|ready|heartbeat)$/;
const isHealthPath = (p) => p.split('?')[0].split('/').some((s) => HEALTH_SEGMENT.test(s)) || /^\/(?:api\/)?(?:status|up|ping)\/?$/.test(p);
// The first quoted path of the line that is a health path, as written (router prefix included).
const healthPath = (l) => [...l.matchAll(/['"`](\/[^'"`]*)/g)].find((m) => isHealthPath(m[1])) ?? null;
// Django urlconf paths have no leading slash.
const djangoHealth = (l) => { const m = /\bpath\(\s*['"]([^'"]*)/.exec(l); return m && isHealthPath('/' + m[1]) ? m : null; };
const CLIENT_CALL = /\b(?:api|axios|fetch|http|https|client)\.get\(|\bfetch\(/;
const ROUTE_LINE = /\.get\(|\.route\(|router\.|app\.|^\s*(?:get|match|forward)\s+['"]|HandleFunc\(/;
const ENV_DESTRUCTURE = /(?:const|let|var)\s*\{([^}]*)\}\s*=\s*process\.env\b/;
const BOOT_SCHEMA = /\.validate\(process\.env\)|cleanEnv\(|\.parse\(process\.env\)|convict\(/;
const RATE_CALL = /\b(\w*(?:[rR]ateLimit|[lL]imiter)|slowDown|RateLimit\.check\w*|check_rate|rate_limit)\(/g;
// A limiter whose line, or the one before it, tests the environment runs in some environments only.
// Only a condition that enables it for production alone counts; switching it off in tests leaves production mounted.
const ENV_GATE = /(?:NODE_ENV|\w\.(?:env|environment|ENVIRONMENT)|app\.get\(\s*['"]env['"]\s*\))\s*===?\s*['"](?:production|prod)['"]|Rails\.env\.production\?/;
const SSL_MODE = /\bsslmode\b['"]?\s*[=:]\s*['"]?([a-z-]+)/i;
const VALIDATES_ENV = /\b(?:validate|parse|safeParse)\(\s*process\.env\b/;
const RATE_MOUNT = /(?:app|router)\.use\(\s*(?:['"][^'"]*['"]\s*,\s*)?\w*[lL]imiter\b|@limiter\.limit\(|Hammer\.check_rate\(|PlugAttack|Rack::Attack/;
// The connector encrypts and authorizes itself, so sslmode=disable on the local hop is not a plaintext link.
const CONNECTOR = /cloudsqlconn|alloydbconn|cloud-sql-python-connector|google\.cloud\.sql\.connector|@google-cloud\/(?:cloud-sql|alloydb)-connector/;
// A method definition (`async rateLimit(key) {`) is not a call.
const RATE_METHOD = /^\s*(?:(?:async|public|private|protected|static)\s+)*\w*(?:[rR]ateLimit|[lL]imiter)\([^)]*\)\s*(?::\s*[\w<>\[\]| ]+)?\s*\{/;
const RATE_DECLARATION = /\bfunction\b|\bdef\s|\bconst\s+\w+\s*=\s*(?:async\s*)?\(/;
export const FAIL_STATUS = /\bstatus(?:_code|Code)?\b[^\n]{0,40}?\b5\d\d\b|HTTP_50\d|SERVICE_UNAVAILABLE|:service_unavailable|abort\(\s*50\d|http\.Status(?:ServiceUnavailable|InternalServerError)/;
// A route line that names a handler defined elsewhere says nothing about its status.
const DELEGATED = /^\s*(?:get|match)\s+['"][^'"]*['"]\s*,\s*[A-Z][\w.]*\s*,\s*:\w+|\bto:\s*['"]\w+#\w+|\bpath\(\s*['"][^'"]*['"]\s*,\s*[\w.]+\s*[,)]/;
const ROUTER_FILE = /(?:^|\/)(?:router|routes|urls)\.\w+$/;
const ENV_READ = /process\.env\.([A-Za-z_]\w*)|process\.env\[['"]([^'"]+)['"]\]|os\.environ\[['"]([^'"]+)['"]\]|os\.getenv\(['"]([^'"]+)['"]|os\.Getenv\("([^"]+)"\)|ENV(?:\[|\.fetch\()\s*["']([^"']+)["']|System\.getenv\("([^"]+)"\)|\b(?:env|getenv)\('([^']+)'|Environment\.GetEnvironmentVariable\("([^"]+)"\)|os\.environ\.get\(['"]([^'"]+)['"]|System\.(?:get_env|fetch_env!)\("([^"]+)"/g;
const INDEX = /createIndex\(|\.index\(|unique:\s*true|@unique|@@index|@@unique|CREATE (?:UNIQUE )?INDEX|create (?:unique )?index|op\.create_index\(|index=True|\bIndex\(|db_index=True|indexes = \[|add_index|create (?:unique_)?index\(|unique=True/;
const TRANSACTION = /startSession\(|withTransaction\(|\$transaction\(|session\.begin\(\)|transaction\.atomic|@Transactional|\.transaction do|Repo\.transaction\(|BeginTx\(|DB::transaction\(|\bBEGIN(?:;|\s+(?:TRANSACTION|WORK|ISOLATION)\b)|session\.commit\(\)|with\s+\w*\.?session\.begin\(|\.transaction\(|[rR]unTransaction\(/;
const SIGTERM = /process\.(?:on|once)\(\s*['"]SIGTERM['"]|signal\.signal\(signal\.SIGTERM|add_signal_handler\(signal\.SIGTERM|addShutdownHook\(|ApplicationStopping|trap\(?\s*['"]TERM['"]/;

// A degraded state answered with 200 is not a failure status, whatever else the file sets.
export const healthTraits = (text) => ({
  failStatus: FAIL_STATUS.test(text) && !(/['"]degraded['"]/.test(text) && !/503/.test(text)),
  revision: /GIT_SHA|GIT_COMMIT|COMMIT_SHA|SOURCE_VERSION|APP_VERSION|BUILD_ID|npm_package_version|RELEASE|\bversion["']?\s*(?::|=(?!=))|return\s+["']?version\b/.test(text),
});

// Env reads a line regex cannot see: pydantic settings fields, and the keys of a Joi/zod schema that validates process.env.
function schemaEnvReads(lines, text, relPath) {
  const out = [];
  const validated = new Set([...text.matchAll(/\b(\w+)(?:\.\w+\([^()]*\))*\.(?:validate|parse|safeParse)\(\s*process\.env\b/g)].map((m) => m[1]));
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
    // `Joi.object()` alone on a line with `.keys({` on the next: the keys start there.
    const next = /\b(?:const|let|var)\s+\w+\s*=\s*(?:Joi|z)\.object\(\)\s*;?\s*$/.test(l) ? lines.findIndex((x, k) => k > i && x.trim()) : -1;
    const s = next > 0 && /^\s*\.keys\(\{/.test(lines[next]) ? next : i;
    if (s === i && !/\b(?:Joi|z)\.object\((?:\)\.keys\()?\s*\{/.test(l)) return;
    // Only the schema handed to the call that validates process.env describes the environment.
    const id = /\b(?:const|let|var)\s+(\w+)\s*=/.exec(l)?.[1];
    if (id ? !validated.has(id) : /\w\s*:\s*(?:Joi|z)\./.test(l) || !VALIDATES_ENV.test(text)) return;
    let depth = 1;
    for (let j = s; j < Math.min(lines.length, s + 60) && depth > 0; j++) {
      const row = j === s ? lines[s].slice(lines[s].indexOf('{') + 1) : lines[j];
      if (depth === 1) for (const m of row.matchAll(/(?:^|,)\s*([A-Z][A-Z0-9_]*)\s*:/g)) out.push({ name: m[1], path: relPath, line: j + 1 });
      depth += (row.match(/\{/g) ?? []).length - (row.match(/\}/g) ?? []).length;
    }
  });
  return out;
}

// Per line: true when it is not inside a function body (top level, or in a top-level object or array literal).
function topLevelLines(lines) {
  const stack = [];
  const defs = [];
  return lines.map((l) => {
    const indent = l.length - l.trimStart().length;
    if (l.trim()) while (defs.length && defs.at(-1) >= indent) defs.pop();
    // An indented line outside every bracket sits in a body whose opener is not tracked (JS blocks): not top level.
    const top = !stack.includes(true) && !defs.length && (indent === 0 || stack.length > 0);
    if (/^\s*def\s/.test(l)) defs.push(indent);
    let before = '';
    for (const ch of l) {
      if (ch === '[') stack.push(false);
      else if (ch === ']') stack.pop();
      else if (ch === '{') stack.push(/\bfunction\b[^{}]*$|=>\s*$|\)\s*$/.test(before));
      else if (ch === '}') stack.pop();
      before += ch;
    }
    return top;
  });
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
  const top = topLevelLines(lines);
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
    const route = djangoHealth(l) ?? (ROUTE_LINE.test(l) && !CLIENT_CALL.test(l) ? healthPath(l) : null);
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
    if ((/z\.object\(/.test(l) && /process\.env/.test(near)) || BOOT_SCHEMA.test(l) || (top[i] && /\b(?:requireEnv|required_env)\(/.test(l) && !/=>|\bfunction\b/.test(l.split(/\b(?:requireEnv|required_env)\(/)[0])) || /requiredEnv|REQUIRED_ENV|assertEnv\(|getRequiredEnv\(/.test(l)
      || (/if\s*\(\s*!process\.env\./.test(l) && /\bthrow\b/.test(lines.slice(i, i + 4).join('\n')))
      || /class\s+\w+\(BaseSettings\)/.test(l) || /ENV\.fetch\(\s*["'][^"']+["']\s*\)/.test(l)
      || (/@ConfigurationProperties/.test(l) && /@Validated/.test(text)) || (/required:"true"/.test(l) && /envconfig/.test(text))) out.bootCheck.push(at);
    if (/x-request-id|correlationId|requestId/i.test(l)) out.requestId.push(at);
    if (/redact|sanitize/i.test(l) && /log|logger/i.test(near)) out.redaction.push(at);
    // Calls and mounts only: enums, strings, declarations and reset/clear helpers are not limiters.
    if (RATE_MOUNT.test(l) || (!RATE_DECLARATION.test(l) && !RATE_METHOD.test(l) && [...l.matchAll(RATE_CALL)].some((m) => !/reset|clear/i.test(m[1])))) {
      // Creating a limiter is not mounting it: DOP33 judges the mounts when there are any.
      const definition = /\b(?:const|let|var)\s+\w+\s*=\s*(\w*(?:[rR]ateLimit|[lL]imiter)|slowDown|RateLimit\.check\w*|check_rate|rate_limit)\(/.test(l);
      out.rateLimits.push({ ...at, ...(definition ? { definition: true } : {}), ...(ENV_GATE.test(l) || ENV_GATE.test(lines[i - 1] ?? '') ? { gated: true } : {}) });
    }
    const ssl = SSL_MODE.exec(l);
    // Rides on `uris` (the only connection-string fact that reaches facts.json); DOP21 reads `sslmode`.
    if (ssl) out.uris.push({ ...at, credentials: false, tls: false, srv: false, sslmode: ssl[1].toLowerCase(), ...(CONNECTOR.test(text) ? { connector: true } : {}) });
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
