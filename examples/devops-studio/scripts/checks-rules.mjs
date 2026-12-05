// One predicate per check the facts can decide. They only read facts: nothing from a target repo runs.
import { RUNTIME_PREDICATES } from './checks-rules-runtime.mjs';
import { isTestPath } from './ecosystems.mjs';
const pass = (note, path, line) => ({ status: 'pass', evidence: [{ ...(path ? { path } : {}), ...(line ? { line } : {}), note }] });
const fail = (...evidence) => ({ status: 'fail', evidence });
const open = (note) => ({ status: 'open', evidence: [{ note }] });
const st = (status, note) => ({ status, evidence: [{ note }] });
const runs = (repo) => repo.ci.flatMap((c) => c.runs.map((r) => ({ ...r, path: c.path })));
const uses = (repo) => repo.ci.flatMap((c) => c.uses.map((u) => ({ ...u, path: c.path })));
const firstKind = (repo, kind) => runs(repo).find((r) => r.kinds.includes(kind));
const firstUse = (repo, re) => uses(repo).find((u) => re.test(u.action));
const found = (hit, note) => pass(note, hit.path, hit.line);
const withNote = (r, note) => ({ ...r, evidence: [...r.evidence, { note }] });
const withNotes = (r, notes) => ({ ...r, evidence: [...r.evidence, ...notes] });
const found_ = (repo, name) => repo.scanners?.[name]?.findings ?? [];
// A count note for scanners whose findings do not change the status.
const withCounts = (r, repo, names) => ({ ...r, evidence: [...r.evidence, ...names.filter((n) => repo.scanners?.[n]?.ran).map((n) => ({ note: `${n}: ${found_(repo, n).length} findings` }))] });
const zizmorBad = (repo, rule, what) => found_(repo, 'zizmor').filter((f) => f.rule === rule).map((f) => ({ path: f.path, line: f.line, note: `zizmor ${what}` }));

// A run inside a workflow gated to one repository does nothing in a copy of the repo.
const gatedOf = (repo, run) => {
  const g = run && repo.ci.find((c) => c.path === run.path)?.gatedTo;
  return g ? `runs only in ${g}` : null;
};
// A run counts when a hosted runner serves it (an unknown label is not doubted) and its CI is certainly connected:
// a Travis or CircleCI file next to a `.github/` folder may be a leftover.
const HOSTED = /^(ubuntu|windows|macos)-/;
const decideRun = (repo, cands, none) => {
  const system = (r) => repo.ci.find((c) => c.path === r.path)?.system;
  // A GitHub job whose label was not found (null) is not hosted; other CI systems have no label to doubt.
  const unknown = (r) => r.runsOn === null && system(r) === 'github';
  const hosted = cands.filter((r) => (!r.runsOn && !unknown(r)) || (r.runsOn && HOSTED.test(r.runsOn)));
  // Another system's file alone does not show that anything runs (travis-ci.org shut down in 2021).
  const ok = hosted.find((r) => ['github', 'gitlab'].includes(system(r)));
  if (ok) return gatedOf(repo, ok) ? open(gatedOf(repo, ok)) : found(ok, none.pass);
  const off = cands.find((r) => !hosted.includes(r));
  if (off && !hosted.length && gatedOf(repo, off)) return fail({ note: `runs on ${off.runsOn ?? 'an unknown runner'}: a runner the repo must provide` }, { note: gatedOf(repo, off) });
  if (off && !hosted.length) return open(!off.runsOn ? 'runner label not found: verify the runner is hosted' : `runs on ${off.runsOn}: a runner the repo must provide`);
  if (hosted.length) return open(`${system(hosted[0])} file present: verify the project is connected`);
  return fail({ note: none.fail });
};
// Per-environment env files, loaded on purpose: .env.development, .env.dev, .env.test, .env.ci (also under config/).
const devOnly = (e) => /^(?:config\/)?\.env\.(.+)$/.exec(e.path)?.[1].split(/[._-]/).some((s) => ['dev', 'development', 'test', 'ci', 'e2e', 'load', 'local'].includes(s)) ?? false;
const CLOUD_KEY = /AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|GOOGLE_CREDENTIALS|GCP_SA_KEY|GCP_CREDENTIALS|AZURE_CREDENTIALS|^credentials_json$/;

export const PREDICATES = {
  DOP01: (repo) => {
    const ci = repo.ci.filter((c) => c.triggers.some((t) => t === 'pull_request' || t === 'merge_request_event'));
    const cands = ci.flatMap((c) => c.runs.map((r) => ({ ...r, path: c.path }))).filter((r) => r.kinds.includes('test'));
    return decideRun(repo, cands, { pass: 'pull request runs the checks', fail: 'no workflow runs tests or checks on pull requests' });
  },
  DOP02: (repo) => {
    // A manifest with an optional lock (NuGet, Gradle) gets a note, not a failure.
    const missing = repo.manifests.filter((m) => m.dependencies > 0 && !m.lockfile);
    const bad = [
      ...missing.filter((m) => !m.lockNote).map((m) => ({ path: m.path, note: 'dependencies without a lockfile' })),
      ...repo.iac.filter((i) => i.kind === 'terraform' && i.providers && !i.lockfile).map((i) => ({ path: i.path, note: 'no .terraform.lock.hcl' })),
    ];
    const notes = [
      ...missing.filter((m) => m.lockNote).map((m) => ({ path: m.path, note: m.lockNote })),
      ...(runs(repo).some((r) => r.kinds.includes('npm-install')) ? [{ note: 'CI installs without the lockfile: use npm ci' }] : []),
    ];
    return withNotes(bad.length ? fail(...bad) : pass('every manifest with dependencies has a lockfile'), notes);
  },
  DOP03: (repo) => {
    if (!repo.ci.some((c) => c.system === 'github')) return st('n/a', 'no GitHub workflow');
    // The lockfile covers step actions but not reusable workflow calls.
    const lock = repo.ci_lockfile;
    const bad = [
      ...uses(repo).filter((u) => !u.pinned && !u.action.startsWith('./') && (!lock || u.reusable)).map((u) => ({ path: u.path, line: u.line, note: `${u.action}@${u.ref} is not pinned to a SHA` })),
      ...(lock ? [] : zizmorBad(repo, 'unpinned-uses', 'unpinned-uses')),
    ];
    return bad.length ? fail(...bad) : pass(lock ? 'actions.lock covers the step actions; reusable workflows are pinned' : 'every action is pinned');
  },
  DOP04: (repo) => {
    // GitLab has no per-workflow token permissions (null): only GitHub entries count.
    if (!repo.ci.some((c) => c.permissions !== null)) return st('n/a', 'no GitHub workflow');
    const bad = [
      ...repo.ci.filter((c) => c.permissions === 'none' || c.permissions === 'partial').map((c) => ({ path: c.path, note: `permissions ${c.permissions}` })),
      ...zizmorBad(repo, 'excessive-permissions', 'excessive-permissions'),
      ...repo.ci.filter((c) => c.untrustedCheckout).map((c) => ({ path: c.path, line: c.untrustedCheckout.line, note: "privileged trigger checks out the pull request's code" })),
      ...zizmorBad(repo, 'dangerous-triggers', 'dangerous-triggers'),
      ...zizmorBad(repo, 'github-env', 'untrusted input written to GITHUB_ENV'),
    ];
    return bad.length ? fail(...bad) : pass('permissions declared');
  },
  DOP05: (repo) => {
    const stored = repo.ci.flatMap((c) => c.secrets.filter((s) => CLOUD_KEY.test(s)).map((s) => ({ path: c.path, line: c.secretLines?.[s], note: `stored cloud key ${s}` })));
    if (stored.length) return fail(...stored);
    const login = firstUse(repo, /configure-aws-credentials|google-github-actions\/auth|azure\/login/);
    if (!login) return st('n/a', 'no cloud login action');
    if (repo.ci.some((c) => c.idToken && c.path === login.path)) return found(login, 'cloud login with id-token');
    const key = repo.ci.filter((c) => c.path === login.path).flatMap((c) => c.secrets).find((s) => /KEY|SECRET|CREDENTIAL/i.test(s));
    return key ? fail({ path: login.path, line: login.line, note: 'cloud login with a stored key secret' }) : open('cloud login without id-token');
  },
  DOP06: (repo, ctx) => {
    if (ctx.plan.protection === false) return st('unavailable', 'the plan has no branch protection');
    if (String(ctx.profile?.org ?? '').trim().toLowerCase() === 'solo') return st('unavailable', 'one-person team: required checks plus a recorded self-review compensate');
    const p = repo.protection;
    if (p == null) return open('no gh access to branch protection');
    return p.requiredChecks && p.requiredReviews >= 1 ? pass('checks and a review are required') : fail({ note: 'default branch lacks required checks or a review' });
  },
  DOP07: (repo) => {
    if (!repo.tests.suites.length) return fail({ note: 'no test command found' });
    return decideRun(repo, runs(repo).filter((r) => r.kinds.includes('test')), { pass: 'a workflow runs the tests', fail: 'tests exist but no workflow runs them' });
  },
  DOP08: (repo) => {
    const i = repo.tests.integration;
    const s = repo.ci.flatMap((c) => c.services.map((x) => ({ ...x, path: c.path })))[0];
    if (s) return found(s, 'database service container in CI');
    return i.testcontainers || i.services ? pass('integration tests with containers') : open('no integration setup seen');
  },
  DOP09: (repo) => {
    const r = firstKind(repo, 'coverage');
    if (r && runs(repo).some((x) => x.path === r.path && x.kinds.includes('coverage-gate'))) return open('coverage gate at a percentage: the check asks for visibility, not a gate');
    return r ? found(r, 'coverage step') : fail({ note: 'no coverage step in CI' });
  },
  DOP10: (repo) => (repo.openapi.length ? (typeof repo.openapi[0] === 'string' ? pass('spec exists', repo.openapi[0]) : pass('spec generated from code', repo.openapi[0].path, repo.openapi[0].line)) : open('no API spec found')),
  DOP11: (repo) => RUNTIME_PREDICATES.DOP11(repo, found_),
  DOP12: (repo) => {
    const g = repo.scanners?.gitleaks;
    if (!g || g.ran === false) {
      // A committed .env needs no scanner, so it is reported even when gitleaks did not run.
      const envs = repo.env_files.filter((e) => !e.ignored && !e.example && !devOnly(e)).map((e) => ({ path: e.path, note: '.env file not git-ignored' }));
      return envs.length ? fail(...envs, { note: 'gitleaks not run' }) : st('not-run', 'gitleaks not run');
    }
    // Only path, line and kind are kept: never the secret value.
    // Tests and docs last: real source findings are the ones to read first.
    const minor = (e) => /\.md$/i.test(e.path) || isTestPath(e.path);
    // The scanner reports one row per commit; the same path, line and rule is one finding.
    const seen = new Map();
    for (const f of g.findings ?? []) {
      const key = `${f.path}\0${f.line}\0${f.rule}`;
      seen.set(key, { f, commits: new Set([...(seen.get(key)?.commits ?? []), f.commit ?? key]) });
    }
    const bad = [
      // The line belongs to the finding's own commit: cite that commit when it is not the reviewed one.
      ...[...seen.values()].map(({ f, commits }) => ({ path: f.path, line: f.line, note: `secret finding: ${f.rule}${f.atHead === false ? ' (history only)' : ''}${commits.size > 1 ? ` (in ${commits.size} commits)` : ''}${commits.size === 1 && f.commit && f.commit !== repo.commit ? ` (cite ${f.path}:${f.line}@${f.commit.slice(0, 7)})` : ''}`, history: f.atHead === false })),
      ...repo.env_files.filter((e) => !e.ignored && !e.example && !devOnly(e)).map((e) => ({ path: e.path, note: '.env file not git-ignored' })),
    ].sort((a, b) => (a.history ?? false) - (b.history ?? false) || minor(a) - minor(b))
      .map(({ history, ...e }) => e);
    const h = repo.history;
    const depth = h?.shallow ? [{ note: `history scan covered ${h.commits} commits (shallow clone)` }] : [];
    const devNotes = repo.env_files.filter((e) => !e.ignored && devOnly(e) && !(g.findings ?? []).some((f) => f.path === e.path))
      .map((e) => ({ path: e.path, note: `${e.path} committed: dev or test values only? to verify` }));
    if (bad.length) return fail(...bad, ...devNotes, ...depth);
    if (devNotes.length) return { status: 'open', evidence: [...devNotes, ...depth] };
    const ok = pass(repo.env_files.length ? 'gitleaks clean and .env files ignored' : 'gitleaks clean; no .env file in the repo');
    return { ...ok, evidence: [...ok.evidence, ...depth] };
  },
  DOP13: (repo) => {
    const audits = runs(repo).filter((r) => r.kinds.includes('audit'));
    const a = audits.find((r) => !r.continueOnError);
    const noBot = repo.update_bots_disabled?.length ? 'Dependabot present but disabled' : 'no update bot';
    const noAudit = audits.length ? 'audit does not block' : 'no dependency audit step';
    const missing = [...(a ? [] : [noAudit]), ...(repo.update_bots.length ? [] : [noBot])];
    const r = missing.length ? fail({ note: missing.join(' and ') }) : found(a, 'dependency audit and update bot');
    const bots = repo.update_bots.map((p) => ({ path: p, note: 'update bot' }));
    return withCounts({ ...r, evidence: [...r.evidence, ...bots] }, repo, ['osv']);
  },
  DOP14: (repo, ctx) => {
    if (!ctx.artifact) return open('artifact kind not stated');
    const rev = repo.health.find((h) => h.revision);
    const missing = [...(repo.deploy.tags ? [] : ['no deploy tag']), ...(rev ? [] : ['no reported revision'])];
    if (ctx.artifact !== 'commit' && ctx.tier >= 2) {
      // From tier 2 the SBOM and signature come on top of the tag and revision.
      if (!firstKind(repo, 'sbom')) missing.push('no SBOM');
      if (!firstKind(repo, 'sign')) missing.push('no signature/provenance step');
    }
    return missing.length ? fail({ note: missing.join(' and ') }) : found(rev, 'tag per deploy and revision reported');
  },
  DOP15: (repo, ctx) => {
    const sem = firstUse(repo, /semgrep/i) ?? firstKind(repo, 'semgrep');
    const ql = firstUse(repo, /codeql-action\/(init|analyze)/i);
    const scanning = ctx.plan?.codeScanning;
    const hit = sem ?? (scanning ? ql : null);
    const noScan = st(scanning === false ? 'unavailable' : 'open', 'CodeQL needs GitHub Code Security on a private repo');
    const res = hit ? found(hit, 'static analysis in CI') : ql ? noScan
      : scanning === false ? fail({ note: 'no CodeQL or Semgrep in CI' })
        : open('no Semgrep or CodeQL workflow: CodeQL default setup is a repository setting, to verify');
    if (!repo.ci_lockfile) return withCounts(res, repo, ['semgrep']);
    // The lockfile pins these actions; DOP03 covers them.
    const kept = found_(repo, 'semgrep').filter((f) => !/mutable-action-tag|third-party-action-not-pinned/.test(f.rule ?? ''));
    return repo.scanners?.semgrep?.ran ? withNote(res, `semgrep: ${kept.length} findings`) : res;
  },
  DOP16: (repo) => {
    const bad = [...repo.config.hardcoded.map((h) => ({ path: h.path, line: h.line, note: `hardcoded ${h.kind}` })),
      ...repo.iac.flatMap((i) => (i.secrets ?? []).map((s) => ({ path: s.path, line: s.line, note: `compose commits a literal value for ${s.name}` }))),
      ...repo.supervisor.flatMap((s) => s.homePaths.map((h) => ({ ...h, note: 'absolute home path' })))];
    return bad.length ? fail(...bad) : pass('no hardcoded config found');
  },
  DOP18: (repo, ctx) => {
    if (ctx.deploy === 'pipeline') {
      if (ctx.plan.environments === false) return st('unavailable', 'the plan has no environment reviewers');
      const e = repo.ci.flatMap((c) => c.environments.map((x) => ({ ...x, path: c.path }))).find((x) => /prod/i.test(x.name));
      return e ? found(e, 'production environment') : fail({ note: 'no production environment in the pipeline' });
    }
    if (ctx.deploy === 'manual') {
      const guides = repo.deploy.guides ?? [];
      const note = guides.length ? [{ note: `deploy guides, not runbooks: ${guides.join(', ')}` }] : [];
      return repo.deploy.runbooks.length ? withNotes({ status: 'open', evidence: [{ path: repo.deploy.runbooks[0], note: 'runbook found; whether it records the go is the expert\'s call' }] }, note) : withNotes(fail({ note: 'no deploy runbook' }), note);
    }
    return open('deploy model not stated');
  },
  DOP19: (repo) => {
    const m = repo.migrations;
    if (m.ignored) return fail({ path: m.folder ?? undefined, note: 'change scripts are git-ignored' });
    const boot = (repo.shellEntrypoints ?? []).filter((e) => e.migrates);
    if (boot.length) return fail(...boot.map((e) => ({ path: e.path, line: e.line, note: 'migrations run at every start' })));
    if (m.tool || m.record) return pass('migrations versioned', m.record?.path, m.record?.line);
    return open('no migration evidence');
  },
  DOP20: (repo, ctx, repoCount, repos = []) => {
    // Compose files describe a dev stack, not the platform.
    // Monitoring roots (Checkly probes and the like) are not the platform either.
    const code = repo.iac.filter((i) => i.kind !== 'compose' && !i.monitoringOnly);
    const monNotes = repo.iac.filter((i) => i.monitoringOnly).map((i) => ({ note: `monitoring as code, not the platform: ${i.path}` }));
    if (!code.length) {
      const other = repos.find((r) => r !== repo && r.iac.some((i) => /^(terraform|pulumi|cdk|cloudformation)$/.test(i.kind) && !i.monitoringOnly));
      if (other) return withNotes(st('n/a', `infrastructure code lives in ${other.name}`), monNotes);
      const owns = repo.roles.some((x) => x === 'service' || x === 'infra');
      return withNotes(ctx.tier >= 2 && owns ? open(`no infrastructure code: at tier ${ctx.tier} the platform should be code`) : st('n/a', 'no infrastructure code'), monNotes);
    }
    const roots = code.filter((i) => i.kind === 'terraform');
    if (!roots.length) return st('n/a', 'no terraform');
    const bad = roots.flatMap((i) => [
      ...(i.lockfile || !i.providers ? [] : [{ path: i.path, note: 'no provider lock' }]),
      ...(!i.backend ? [{ path: i.path, note: 'no backend block: local state' }] : i.backend.locking && i.backend.encryption ? [] : [{ path: i.path, line: i.backend.line, note: 'backend lacks locking or encryption' }]),
    ]);
    if (!firstKind(repo, 'iac-validate')) bad.push({ note: 'no workflow validates the IaC' });
    return withNotes(withCounts(bad.length ? fail(...bad) : pass('IaC validated, locked and encrypted'), repo, ['checkov']), monNotes);
  },
  DOP21: (repo) => {
    const bad = [
      ...repo.mongo.uris.filter((u) => u.credentials).map((u) => ({ path: u.path, line: u.line, note: 'credentials in a literal URI' })),
      ...repo.mongo.uris.filter((u) => ['disable', 'allow', 'prefer'].includes(u.sslmode) && !u.connector).map((u) => ({ path: u.path, line: u.line, note: `sslmode=${u.sslmode} does not enforce TLS` })),
    ];
    if (bad.length) return fail(...bad);
    const viaConnector = repo.mongo.uris.filter((u) => u.connector).map((u) => ({ path: u.path, line: u.line, note: 'sslmode=disable behind a Cloud SQL or AlloyDB connector, which encrypts: to verify' }));
    if (viaConnector.length) return { status: 'open', evidence: viaConnector };
    const enforced = (u) => u.tls || u.srv || ['verify-full', 'verify-ca', 'require'].includes(u.sslmode);
    if (!repo.mongo.uris.length || !repo.mongo.uris.every(enforced)) return open('no TLS evidence');
    const req = repo.mongo.uris.filter((u) => u.sslmode === 'require').map((u) => ({ path: u.path, line: u.line, note: 'sslmode=require encrypts without verifying the server' }));
    return withNotes(pass('no evidence of failure; cluster settings stay open'), req);
  },
  DOP23: (repo) => (repo.mongo.indexes.length && firstKind(repo, 'index') ? found(repo.mongo.indexes[0], 'indexes declared and verified') : open(`no ${[repo.mongo.indexes.length ? '' : 'index declarations', firstKind(repo, 'index') ? '' : 'verify step'].filter(Boolean).join(' or ')} seen`)),
  DOP24: (repo) => (!repo.mongo.drivers.length && repo.mongo.transactions.length ? withNote(found(repo.mongo.transactions[0], 'transactions used'), 'the durable-write setting is the expert\'s call') : repo.mongo.writeConcern.length || repo.mongo.transactions.length ? found(repo.mongo.writeConcern[0] ?? repo.mongo.transactions[0], 'write concern or transactions used') : open(repo.mongo.drivers.length ? 'no write concern or transaction seen' : 'no transaction seen')),
  DOP27: (repo) => {
    const z = firstUse(repo, /zap/i) ?? firstKind(repo, 'zap');
    return z ? found(z, 'ZAP step') : fail({ note: 'no ZAP step' });
  },
  DOP28: (repo) => {
    const probe = (repo.platformChecks ?? [])[0];
    if (!repo.health.length) return probe ? found(probe, `health probed by the platform (${probe.kind})`) : open('no health route');
    const bad = repo.health.filter((h) => h.failStatus === false);
    if (bad.length) return fail(...bad.map((h) => ({ path: h.path, line: h.line, note: `${h.route} never returns non-2xx` })));
    return repo.health.some((h) => h.failStatus) ? found(repo.health.find((h) => h.failStatus), 'health returns non-2xx on failure') : open('health failure status unknown');
  },
  DOP29: (repo) => (repo.logging.requestId && repo.logging.redaction ? found(repo.logging.requestId, 'request id and redaction') : open(`${repo.logging.requestId ? '' : 'request id '}${!repo.logging.requestId && !repo.logging.redaction ? 'and ' : ''}${repo.logging.redaction ? '' : 'redaction '}not seen`)),
  DOP32: (repo, ctx) => {
    if (!repo.load_tests.length) return fail({ note: 'no load test file' });
    if (!(ctx.tier >= 2)) return pass('load test file exists', repo.load_tests[0]);
    return firstKind(repo, 'load') ? pass('load test runs', repo.load_tests[0]) : fail({ note: 'no load test run' });
  },
  DOP33: (repo) => {
    const s = repo.security;
    if (s.credentialLookups.length) return fail(...s.credentialLookups.map((l) => ({ ...l, note: 'credential lookup scans rows with a slow compare' })));
    const mounts = s.rateLimits.filter((r) => !r.definition);
    const limits = mounts.length ? mounts : s.rateLimits;
    const gated = limits.filter((r) => r.gated);
    if (gated.length && gated.length === limits.length) return fail(...gated.map((r) => ({ path: r.path, line: r.line, note: 'mounted only in some environments' })));
    return limits.length ? found(limits.find((r) => !r.gated), 'rate limiter mounted') : open('no rate limiter seen');
  },
  DOP34: (repo) => {
    const ex = repo.env_files.filter((e) => e.example);
    if (!repo.config.envReads.length) return open('no env reads');
    return ex.length && repo.config.bootCheck ? found(repo.config.bootCheck, 'boot check and example file') : fail({ note: `${[ex.length ? '' : 'no example file', repo.config.bootCheck ? '' : 'no boot check'].filter(Boolean).join(' and ')} for env reads` });
  },
  DOP35: RUNTIME_PREDICATES.DOP35,
  DOP38: RUNTIME_PREDICATES.DOP38,
  DOP39: RUNTIME_PREDICATES.DOP39,
  DOP40: (repo, ctx, repoCount) => (repoCount === 1 ? st('n/a', 'one repo') : repo.mongo.schemas.length ? open('schema files present; drift check is the expert\'s call') : pass('no schema files')),
  DOP41: (repo) => {
    const m = repo.mcp;
    if (!m) return open('no MCP facts');
    const bad = [];
    // A detector that found nothing either way is not a failure: only a seen write scope or missing auth fails.
    const unknown = [];
    if (m.defaultScopes?.write) bad.push({ path: m.defaultScopes.path, line: m.defaultScopes.line, note: 'default scopes are not read-only' });
    else if (!m.defaultScopes) unknown.push({ note: 'default scopes not found: to verify' });
    if (!m.transportAuth) bad.push({ note: 'transport has no auth' });
    if (!m.audit) unknown.push({ note: 'tool-call audit not found: to verify' });
    if (bad.length) return fail(...bad, ...unknown);
    return unknown.length ? { status: 'open', evidence: unknown } : found(m.audit, 'read-only scopes, transport auth and audit');
  },
};
