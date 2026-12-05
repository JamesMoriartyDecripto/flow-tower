import { describe, it, expect } from 'vitest';
import { scanSource, healthTraits } from '../examples/devops-studio/scripts/detect-code.mjs';
import { openapi } from '../examples/devops-studio/scripts/detect-files.mjs';
import { detectHealth } from '../examples/devops-studio/scripts/detect-health.mjs';

const scan = (t: string, isTest = false) => scanSource('src/a.ts', t, { isTest });

describe('scanSource review fixes', () => {
  it('counts status, up and ping only as the whole path', { timeout: 20000 }, () => {
    expect(scan("router.get('/status/:jobId', h);").health).toHaveLength(0);
    expect(scan("router.get('/status', h);").health).toHaveLength(1);
    expect(scan("api.get('/health')").health).toHaveLength(0);
  });
  it('keeps a hash private member as code and blanks block comments', { timeout: 20000 }, () => {
    expect(scanSource('src/a.js', '  #limiter = rateLimit({max:5})', { isTest: false }).rateLimits).toHaveLength(1);
    expect(scan("/*\n app.get('/health', h)\n*/").health).toHaveLength(0);
  });
  it('records PORT, not the rest element', { timeout: 20000 }, () => {
    expect(scan('const { PORT = 3000, ...rest } = process.env;').envReads.map((e: { name: string }) => e.name)).toEqual(['PORT']);
  });
});

describe('scanSource review fixes of steps 21-24', () => {
  it('counts a health segment but not a nested status', { timeout: 20000 }, () => {
    expect(scan("router.get('/orders/:id/status', h)\n").health).toEqual([]);
    expect(scan("router.get('/api/health', h)\n").health).toHaveLength(1);
  });
  it('gates only a production-only limiter', { timeout: 20000 }, () => {
    expect(scan("if (process.env.NODE_ENV !== 'test') app.use(apiLimiter)\n").rateLimits[0]).not.toHaveProperty('gated');
    expect(scan("if (process.env.NODE_ENV === 'production') app.use(limiter)\n").rateLimits[0]).toHaveProperty('gated', true);
  });
  it('counts requireEnv outside function bodies only', { timeout: 20000 }, () => {
    expect(scan("const config = {\n  db: requireEnv('DB'),\n}\n").bootCheck).toHaveLength(1);
    expect(scan("function f() {\n  requireEnv('X')\n}\n").bootCheck).toHaveLength(0);
  });
  it('sees openapi_url=None across lines', { timeout: 20000 }, () => {
    const files = [{ path: 'a.py', text: 'app = FastAPI(\n  title="x",\n  openapi_url=None,\n)\n' }];
    expect(openapi(files.map((f) => f.path), (p) => files.find((f) => f.path === p)?.text ?? null)).toEqual([]);
  });
});

describe('scanSource round 3', () => {
  it('sees a config.env gate', { timeout: 20000 }, () => {
    expect(scan("if (config.env === 'production') app.use('/v1/auth', authLimiter);").rateLimits[0]).toMatchObject({ gated: true });
  });
  it('follows chained calls to the schema', { timeout: 20000 }, () => {
    const r = scan("const envVarsSchema = Joi.object().keys({ JWT_SECRET: Joi.string() });\nconst { value: envVars } = envVarsSchema.prefs({ errors: { label: 'key' } }).validate(process.env);");
    expect(r.envReads.map((e: { name: string }) => e.name)).toContain('JWT_SECRET');
  });
  it('ignores a lazy requireEnv at top level', { timeout: 20000 }, () => {
    expect(scan("export const getKey = () => requireEnv('KEY');").bootCheck).toHaveLength(0);
    expect(scan("const KEY = requireEnv('KEY');").bootCheck).toHaveLength(1);
  });
});

describe('scanSource Joi keys()', () => {
  it('reads Joi.object().keys as schema keys', { timeout: 20000 }, () => {
    const r = scan('const s = Joi.object().keys({\n  JWT_SECRET: Joi.string(),\n})\ns.validate(process.env);');
    expect(r.envReads.map((e: { name: string }) => e.name)).toContain('JWT_SECRET');
  });
});

describe('scanSource schemas and limiters', () => {
  const names = (r: { envReads: { name: string }[] }) => r.envReads.map((e) => e.name);
  it('reads pydantic settings fields and Joi keys as env reads', { timeout: 20000 }, () => {
    expect(names(scanSource('a.py', 'class Settings(BaseSettings):\n    secret_key: str\n', { isTest: false }))).toContain('SECRET_KEY');
    expect(names(scan('const s = Joi.object({ JWT_SECRET: Joi.string() });\ns.validate(process.env);'))).toContain('JWT_SECRET');
  });
  it('counts requireEnv only at top level', { timeout: 20000 }, () => {
    expect(scan("  requireEnv('X');").bootCheck).toHaveLength(0);
    expect(scan("requireEnv('X');").bootCheck).toHaveLength(1);
  });
  it('marks an environment-gated limiter and knows Elixir calls', { timeout: 20000 }, () => {
    const r = scan("if (process.env.NODE_ENV === 'production') {\n  app.use('/v1/auth', authLimiter);\n}");
    expect(r.rateLimits[0]).toMatchObject({ gated: true });
    expect(scanSource('a.ex', 'RateLimit.check_burst_and_hourly(k)', { isTest: false }).rateLimits).toHaveLength(1);
  });
});

describe('scanSource', () => {
  it('flags credentialed srv uri without leaking it', { timeout: 20000 }, () => {
    const r = scan("const u = 'mongodb+srv://user:s3cret@cluster0.example.net/app';");
    expect(r.uris[0]).toMatchObject({ credentials: true, srv: true });
    expect(JSON.stringify(r)).not.toContain('s3cret');
  });
  it('treats placeholders as no credentials', { timeout: 20000 }, () => {
    const r = scan('const u = `mongodb://${USER}:${PASS}@db/app?tls=true`;');
    expect(r.uris[0]).toMatchObject({ credentials: false, tls: true });
  });
  it('treats a password as placeholder only when the whole value is one', { timeout: 20000 }, () => {
    const r = scan('const u = "mongodb://app:Xy7$k2Lq@db/app";');
    expect(r.uris[0]).toMatchObject({ credentials: true });
    expect(r.hardcoded.some((h: { kind: string }) => h.kind === 'mongo-uri')).toBe(true);
    for (const p of ['<password>', 'changeme', '$DB_PASS']) {
      expect(scan(`const u = "mongodb://app:${p}@db/app";`).uris[0]).toMatchObject({ credentials: false });
    }
  });
  it('reads health fail status', { timeout: 20000 }, () => {
    expect(scan("app.get('/health', (q, res) => res.status(503).end());").health[0].failStatus).toBe(true);
    expect(scan("app.get('/health', (q, res) => res.json({}));").health[0].failStatus).toBe(false);
  });
  it('collects hosts', { timeout: 20000 }, () => {
    const t = "fetch('http://repo-b:8080/')";
    expect(scan(t).hosts).toEqual(['repo-b']);
    expect(scan(t).hardcoded).toHaveLength(1);
    expect(scan(t, true).hardcoded).toHaveLength(0);
  });
  it('reads env', { timeout: 20000 }, () => {
    expect(scan('const s = process.env.JWT_SECRET;').envReads[0].name).toBe('JWT_SECRET');
  });
  it('finds credential lookups', { timeout: 20000 }, () => {
    const r = scan('const u = await db.findMany();\nfor (const x of u) {\n  await bcrypt.compare(p, x.h);\n}');
    expect(r.credentialLookups).toEqual([{ path: 'src/a.ts', line: 1 }]);
  });
  it('finds shutdown and mcp scopes', { timeout: 20000 }, () => {
    expect(scan("process.on('SIGTERM', stop);").shutdown).toHaveLength(1);
    expect(scan("export const DEFAULT_SCOPES = ['read:entities', 'write:entities']").mcpDefaultScopes[0].write).toBe(true);
  });
  it('hardcodes only IPs, dotless names and explicit ports', { timeout: 20000 }, () => {
    const hard = (u: string) => scan(`a('${u}');`).hardcoded.length;
    expect(hard('https://t.me/x')).toBe(0);
    expect(hard('https://etherscan.io/a')).toBe(0);
    expect(hard('http://72.60.178.128:5002/v1')).toBe(1);
    expect(hard('http://repo-b/')).toBe(1);
    expect(hard('https://api.example.com:8443/')).toBe(1);
  });
  it('skips reserved host names', { timeout: 20000 }, () => {
    expect(scan("a('https://cdn.test.invalid/x.png'); b('http://api.test/');").hosts).toEqual([]);
  });
  it('reads health only from route definitions', { timeout: 20000 }, () => {
    expect(scan("const skip = ['/health'];").health).toEqual([]);
    expect(scan("app.get('/health', (q, r) => r.status(503).end());").health[0].failStatus).toBe(true);
    expect(scan("app.get('/health', (q, r) => r.json({ status: 'degraded' }));\nr.status(500);").health[0].failStatus).toBe(false);
  });
  it('matches rate limiter calls only', { timeout: 20000 }, () => {
    expect(scan("const s = 'rate_limited';").rateLimits).toEqual([]);
    expect(scan('app.use(apiLimiter);').rateLimits).toHaveLength(1);
    expect(scan('const l = rateLimit({});').rateLimits).toHaveLength(1);
  });
  it('finds credential lookups within 25 lines', { timeout: 20000 }, () => {
    const t = 'const u = await db.findMany();\n' + '\n'.repeat(15) + 'for (const x of u) { if (await compare(p, x.h)) ok(); }';
    expect(scan(t).credentialLookups).toEqual([{ path: 'src/a.ts', line: 1 }]);
  });
  it('finds a multi-line findMany scan with a named verify function', { timeout: 20000 }, () => {
    const t = 'const sessions = await prisma.session.findMany({\n  where: { active: true },\n});\nfor (const session of sessions) {\n  const ok = await verifyRefreshToken(session.refreshToken, token);\n}';
    expect(scan(t).credentialLookups).toEqual([{ path: 'src/a.ts', line: 1 }]);
  });
  it('accepts more boot checks', { timeout: 20000 }, () => {
    expect(scan('requireEnv("A");').bootCheck).toHaveLength(1);
    expect(scan('if (!process.env.A) {\n  throw new Error("x");\n}').bootCheck).toHaveLength(1);
  });
  it('ignores commented-out boot checks', { timeout: 20000 }, () => {
    const code = "if (!KEY) throw new Error('x');\nrequireEnv('KEY');";
    expect(scan(code.split('\n').map((l) => '// ' + l).join('\n')).bootCheck).toHaveLength(0);
    expect(scan(code).bootCheck.length).toBeGreaterThan(0);
  });
  it('reads facts from other languages', { timeout: 20000 }, () => {
    expect(scan('signal.signal(signal.SIGTERM, h)').shutdown[0]).toMatchObject({ via: 'handler' });
    expect(scan('class Settings(BaseSettings):').bootCheck).toHaveLength(1);
    expect(scan('op.create_index("ix", "t", ["c"])').indexes).toHaveLength(1);
    expect(scan('with transaction.atomic():').transactions).toHaveLength(1);
    expect(scan('p := os.Getenv("PORT")').envReads[0].name).toBe('PORT');
  });
  it('reads framework health routes, env schemas, indexes and limiters', { timeout: 20000 }, () => {
    expect(scanSource('a.py', '@app.get("/healthz")', { isTest: false }).health[0].route).toBe('/healthz');
    expect(scanSource('a.ex', 'get "/health", HealthController, :index', { isTest: false }).health[0].route).toBe('/health');
    expect(scan('envVarsSchema.validate(process.env)').bootCheck).toHaveLength(1);
    expect(scan('const { PORT, DB_URL } = process.env;').envReads.map((e) => e.name)).toEqual(['PORT', 'DB_URL']);
    expect(scan('email: { type: String, unique: true }').indexes).toHaveLength(1);
    expect(scanSource('a.tsx', '{ index: true, element: <Home /> }', { isTest: false }).indexes).toHaveLength(0);
    expect(scan('await resetRateLimit(userId)').rateLimits).toHaveLength(0);
    expect(scan('export function clearJourneyRateLimit(').rateLimits).toHaveLength(0);
    expect(scan("app.use('/v1/auth', authLimiter)").rateLimits).toHaveLength(1);
  });

  it('reads a Joi schema split over two lines and marks limiter definitions', { timeout: 20000 }, () => {
    const src = "const envVarsSchema = Joi.object()\n  .keys({\n    JWT_SECRET: Joi.string().required(),\n  })\n  .unknown();\nconst { value } = envVarsSchema.prefs({ errors: { label: 'key' } }).validate(process.env);\n";
    expect(scan(src).envReads.map((e) => e.name)).toContain('JWT_SECRET');
    expect(scan('const authLimiter = rateLimit({ windowMs: 1000, max: 20 });').rateLimits[0]).toMatchObject({ definition: true });
  });

  it('reads a 5xx status in a conditional and leaves a delegated route unknown', { timeout: 20000 }, () => {
    const src = "app.get('/health', (req, res) => {\n  return Response.json(body, { status: overallStatus === 'error' ? 500 : 200 });\n});";
    expect(scan(src).health[0].failStatus).toBe(true);
    const ex = scanSource('lib/app_web/router.ex', 'get "/health", Api.SystemController, :readiness', { isTest: false });
    expect(ex.health[0].failStatus).toBeNull();
  });

  it('records the literal route path and the path a file route serves', { timeout: 20000 }, () => {
    expect(scanSource('api/h.py', '@router.get("/health-check/")\n', { isTest: false }).health[0].route).toBe('/health-check/');
    const src = 'export const loader = () => {\n  return json({}, { status: 500 });\n};\n';
    const out = detectHealth(['apps/remix/app/routes/api+/health.ts'], () => src);
    expect(out.health[0]).toMatchObject({ route: '/api/health', line: 2 });
  });
});

describe('scanSource method definitions and Elixir env', () => {
  it('does not count a limiter method definition as a call', { timeout: 20000 }, () => {
    expect(scan('class A {\n  async rateLimit(key: string, limit: number) {\n  }\n}\n').rateLimits).toHaveLength(0);
    expect(scan('app.use(rateLimit({ windowMs: 1 }))').rateLimits).toHaveLength(1);
  });
  it('reads Elixir System env calls', { timeout: 20000 }, () => {
    const names = (t: string) => scanSource('config/runtime.exs', t, { isTest: false }).envReads.map((e: { name: string }) => e.name);
    expect(names('config :app, secret: System.fetch_env!("SECRET_KEY_BASE")')).toEqual(['SECRET_KEY_BASE']);
    expect(names('port = System.get_env("PORT", "4000")')).toEqual(['PORT']);
  });
  it('counts a revision only when a build id or a version key is reported', { timeout: 20000 }, () => {
    expect(healthTraits("app.get('/health', (q, r) => r.json({ ok: true })) // version 2 of the API").revision).toBe(false);
    expect(healthTraits('r.json({ ok: true, version: process.env.GIT_SHA })').revision).toBe(true);
  });
});
