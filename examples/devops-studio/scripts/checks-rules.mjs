// One predicate per check the facts can decide. They only read facts: nothing from a target repo runs.
const pass = (note, path, line) => ({ status: 'pass', evidence: [{ ...(path ? { path } : {}), ...(line ? { line } : {}), note }] });
const fail = (...evidence) => ({ status: 'fail', evidence });
const open = (note) => ({ status: 'open', evidence: [{ note }] });
const st = (status, note) => ({ status, evidence: [{ note }] });
const runs = (repo) => repo.ci.flatMap((c) => c.runs.map((r) => ({ ...r, path: c.path })));
const uses = (repo) => repo.ci.flatMap((c) => c.uses.map((u) => ({ ...u, path: c.path })));
const firstRun = (repo, re) => runs(repo).find((r) => re.test(r.text));
const firstUse = (repo, re) => uses(repo).find((u) => re.test(u.action));
const found = (hit, note) => pass(note, hit.path, hit.line);
const found_ = (repo, name) => repo.scanners?.[name]?.findings ?? [];
// A count note for scanners whose findings do not change the status.
const withCounts = (r, repo, names) => ({ ...r, evidence: [...r.evidence, ...names.filter((n) => repo.scanners?.[n]?.ran).map((n) => ({ note: `${n}: ${found_(repo, n).length} findings` }))] });
const zizmorBad = (repo, rule, what) => found_(repo, 'zizmor').filter((f) => f.rule === rule).map((f) => ({ path: f.path, line: f.line, note: `zizmor ${what}` }));
const isExample = (p) => /example|sample|template/i.test(p);

export const PREDICATES = {
  DOP01: (repo) => {
    const ci = repo.ci.filter((c) => c.triggers.some((t) => t === 'pull_request' || t === 'merge_request_event'));
    const run = ci.flatMap((c) => c.runs.map((r) => ({ ...r, path: c.path }))).find((r) => /\b(test|check|vitest|jest|pytest)\b/.test(r.text));
    return run ? found(run, 'pull request runs the checks') : fail({ note: 'no workflow runs tests or checks on pull requests' });
  },
  DOP02: (repo) => {
    const bad = [
      ...repo.manifests.filter((m) => m.dependencies > 0 && !m.lockfile).map((m) => ({ path: m.path, note: 'dependencies without a lockfile' })),
      ...repo.iac.filter((i) => i.kind === 'terraform' && !i.lockfile).map((i) => ({ path: i.path, note: 'no .terraform.lock.hcl' })),
    ];
    return bad.length ? fail(...bad) : pass('every manifest with dependencies has a lockfile');
  },
  DOP03: (repo) => {
    const bad = [
      ...uses(repo).filter((u) => !u.pinned && !u.action.startsWith('./')).map((u) => ({ path: u.path, line: u.line, note: `${u.action}@${u.ref} is not pinned to a SHA` })),
      ...zizmorBad(repo, 'unpinned-uses', 'unpinned-uses'),
    ];
    return bad.length ? fail(...bad) : pass('every action is pinned');
  },
  DOP04: (repo) => {
    if (!repo.ci.length) return open('no workflow');
    const bad = [
      ...repo.ci.filter((c) => c.permissions === 'none' || c.permissions === 'partial').map((c) => ({ path: c.path, note: `permissions ${c.permissions}` })),
      ...zizmorBad(repo, 'excessive-permissions', 'excessive-permissions'),
    ];
    return bad.length ? fail(...bad) : pass('permissions declared');
  },
  DOP05: (repo) => {
    const login = firstUse(repo, /configure-aws-credentials|google-github-actions\/auth|azure\/login/);
    if (!login) return st('n/a', 'no cloud login action');
    if (repo.ci.some((c) => c.idToken)) return found(login, 'cloud login with id-token');
    const key = repo.ci.flatMap((c) => c.secrets).find((s) => /KEY|SECRET|CREDENTIAL/i.test(s));
    return key ? fail({ path: login.path, line: login.line, note: 'cloud login with a stored key secret' }) : open('cloud login without id-token');
  },
  DOP06: (repo, ctx) => {
    if (ctx.plan.protection === false) return st('unavailable', 'the plan has no branch protection');
    const p = repo.protection;
    if (p == null) return open('no gh access to branch protection');
    return p.requiredChecks && p.requiredReviews >= 1 ? pass('checks and a review are required') : fail({ note: 'default branch lacks required checks or a review' });
  },
  DOP07: (repo) => {
    if (!repo.tests.suites.length) return fail({ note: 'no test command found' });
    const run = firstRun(repo, /test|vitest|jest|pytest/);
    return run ? found(run, 'a workflow runs the tests') : fail({ note: 'tests exist but no workflow runs them' });
  },
  DOP08: (repo) => {
    const i = repo.tests.integration;
    const s = repo.ci.flatMap((c) => c.services.map((x) => ({ ...x, path: c.path })))[0];
    if (s) return found(s, 'database service container in CI');
    return i.testcontainers || i.services ? pass('integration tests with containers') : open('no integration setup seen');
  },
  DOP09: (repo) => {
    const r = firstRun(repo, /coverage|--cov|\bc8\b|\bnyc\b/);
    return r ? found(r, 'coverage step') : fail({ note: 'no coverage step in CI' });
  },
  DOP10: (repo) => (repo.openapi.length ? pass('spec exists', repo.openapi[0]) : open('no API spec found')),
  DOP11: (repo) => {
    const bad = [];
    for (const s of repo.supervisor) {
      const at = { path: s.path, line: s.line };
      if (!s.user || s.user === 'root') bad.push({ ...at, note: 'runs as root' });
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
    return repo.supervisor.length || repo.dockerfiles.length ? pass('unprivileged and supervised') : open('no supervisor or Dockerfile found');
  },
  DOP12: (repo) => {
    const g = repo.scanners.gitleaks;
    if (!g || g.ran === false) return st('not-run', 'gitleaks not run');
    // Only path, line and kind are kept: never the secret value.
    // Tests and docs last: real source findings are the ones to read first.
    const minor = (e) => /\.md$/i.test(e.path) || e.path.split('/').slice(0, -1).some((s) => /^(tests?|__tests__|spec|fixtures)$/.test(s));
    const bad = [
      ...(g.findings ?? []).map((f) => ({ path: f.path, line: f.line, note: `secret finding: ${f.rule}` })),
      ...repo.env_files.filter((e) => !e.ignored && !isExample(e.path)).map((e) => ({ path: e.path, note: '.env file not git-ignored' })),
    ].sort((a, b) => minor(a) - minor(b));
    return bad.length ? fail(...bad) : pass('gitleaks clean and .env files ignored');
  },
  DOP13: (repo) => {
    const a = firstRun(repo, /npm audit|pnpm audit|yarn audit|osv-scanner|trivy/);
    const r = a && repo.update_bots.length ? found(a, 'dependency audit and update bot') : fail({ note: 'missing dependency audit step or update bot' });
    return withCounts(r, repo, ['osv']);
  },
  DOP14: (repo, ctx) => {
    if (!ctx.artifact) return open('artifact kind not stated');
    if (ctx.artifact === 'commit') {
      const rev = repo.health.find((h) => h.revision);
      return repo.deploy.tags && rev ? found(rev, 'tag per deploy and revision reported') : fail({ note: 'commit artifact: no deploy tag or no reported revision' });
    }
    return firstRun(repo, /sbom|syft/i) && firstRun(repo, /cosign|attest/i) ? pass('SBOM and signature steps') : fail({ note: 'no SBOM or signature/provenance step' });
  },
  DOP15: (repo) => {
    const u = firstUse(repo, /codeql|semgrep/i);
    const r = firstRun(repo, /semgrep/i);
    const hit = u ?? r;
    return withCounts(hit ? found(hit, 'static analysis in CI') : fail({ note: 'no CodeQL or Semgrep in CI' }), repo, ['semgrep']);
  },
  DOP16: (repo) => {
    const bad = [...repo.config.hardcoded.map((h) => ({ path: h.path, line: h.line, note: `hardcoded ${h.kind}` })), ...repo.supervisor.flatMap((s) => s.homePaths.map((h) => ({ ...h, note: 'absolute home path' })))];
    return bad.length ? fail(...bad) : pass('no hardcoded config found');
  },
  DOP18: (repo, ctx) => {
    if (ctx.deploy === 'pipeline') {
      if (ctx.plan.environments === false) return st('unavailable', 'the plan has no environment reviewers');
      const e = repo.ci.flatMap((c) => c.environments.map((x) => ({ ...x, path: c.path }))).find((x) => /prod/i.test(x.name));
      return e ? found(e, 'production environment') : fail({ note: 'no production environment in the pipeline' });
    }
    if (ctx.deploy === 'manual') return repo.deploy.runbooks.length ? pass('deploy runbook', repo.deploy.runbooks[0]) : fail({ note: 'no deploy runbook' });
    return open('deploy model not stated');
  },
  DOP19: (repo) => {
    const m = repo.migrations;
    if (m.ignored) return fail({ path: m.folder ?? undefined, note: 'change scripts are git-ignored' });
    if (m.tool || m.record) return pass('migrations versioned', m.record?.path, m.record?.line);
    return open('no migration evidence');
  },
  DOP20: (repo) => {
    const roots = repo.iac.filter((i) => i.kind === 'terraform');
    if (!roots.length) return st('n/a', 'no terraform');
    const bad = roots.flatMap((i) => [
      ...(i.lockfile ? [] : [{ path: i.path, note: 'no provider lock' }]),
      ...(i.backend?.locking && i.backend.encryption ? [] : [{ path: i.path, line: i.backend?.line, note: 'backend lacks locking or encryption' }]),
    ]);
    if (!firstRun(repo, /terraform (validate|plan)|tflint/)) bad.push({ note: 'no workflow validates the IaC' });
    return withCounts(bad.length ? fail(...bad) : pass('IaC validated, locked and encrypted'), repo, ['checkov']);
  },
  DOP21: (repo) => {
    const bad = repo.mongo.uris.filter((u) => u.credentials);
    if (bad.length) return fail(...bad.map((u) => ({ path: u.path, line: u.line, note: 'credentials in a literal URI' })));
    return repo.mongo.uris.length && repo.mongo.uris.every((u) => u.tls || u.srv) ? pass('no evidence of failure; cluster settings stay open') : open('no TLS evidence');
  },
  DOP23: (repo) => (repo.mongo.indexes.length && firstRun(repo, /index/i) ? found(repo.mongo.indexes[0], 'indexes declared and verified') : open('no index declarations or verify step')),
  DOP24: (repo) => (repo.mongo.writeConcern.length || repo.mongo.transactions.length ? found(repo.mongo.writeConcern[0] ?? repo.mongo.transactions[0], 'write concern or transactions used') : open('no write concern or transaction use')),
  DOP27: (repo) => {
    const z = firstUse(repo, /zap/i) ?? firstRun(repo, /zap/i);
    return z ? found(z, 'ZAP step') : fail({ note: 'no ZAP step' });
  },
  DOP28: (repo) => {
    if (!repo.health.length) return open('no health route');
    const bad = repo.health.filter((h) => h.failStatus === false);
    if (bad.length) return fail(...bad.map((h) => ({ path: h.path, line: h.line, note: `${h.route} never returns non-2xx` })));
    return repo.health.some((h) => h.failStatus) ? found(repo.health.find((h) => h.failStatus), 'health returns non-2xx on failure') : open('health failure status unknown');
  },
  DOP29: (repo) => (repo.logging.requestId && repo.logging.redaction ? found(repo.logging.requestId, 'request id and redaction') : open('request id or redaction not seen')),
  DOP32: (repo) => (repo.load_tests.length && firstRun(repo, /k6|gatling|locust/i) ? pass('load test runs', repo.load_tests[0]) : fail({ note: 'no load test run' })),
  DOP33: (repo) => {
    const s = repo.security;
    if (s.credentialLookups.length) return fail(...s.credentialLookups.map((l) => ({ ...l, note: 'credential lookup scans rows' })));
    return s.rateLimits.length ? found(s.rateLimits[0], 'rate limiter mounted') : open('no rate limiter seen');
  },
  DOP34: (repo) => {
    const ex = repo.env_files.filter((e) => isExample(e.path));
    if (!repo.config.envReads.length) return open('no env reads');
    return ex.length && repo.config.bootCheck ? found(repo.config.bootCheck, 'boot check and example file') : fail({ note: 'no example file or boot check for env reads' });
  },
  DOP35: (repo) => (repo.logging.libs.length && repo.supervisor.some((s) => s.logRotation) ? pass('structured logger and rotation') : open('no structured logger or rotation seen')),
  DOP38: (repo) => (repo.shutdown.length && repo.supervisor.some((s) => s.stopTimeout) ? found(repo.shutdown[0], 'SIGTERM handler and stop timeout') : open('no shutdown handler or stop timeout')),
  DOP39: (repo) => {
    const r = repo.runtime;
    return r.nvmrc || r.engines || r.ciVersions.length ? open('a version is stated; agreement with the hosts is the expert\'s call') : open('no runtime version stated');
  },
  DOP40: (repo) => (repo.mongo.schemas.length ? open('schema files present; drift check is the expert\'s call') : pass('no schema files')),
  DOP41: (repo) => {
    const m = repo.mcp;
    if (!m) return open('no MCP facts');
    const bad = [];
    if (!m.defaultScopes || m.defaultScopes.write) bad.push({ path: m.defaultScopes?.path, line: m.defaultScopes?.line, note: 'default scopes are not read-only' });
    if (!m.transportAuth) bad.push({ note: 'transport has no auth' });
    if (!m.audit) bad.push({ note: 'tool calls are not audited' });
    return bad.length ? fail(...bad) : found(m.audit, 'read-only scopes, transport auth and audit');
  },
};
