export interface Loc { path: string; line: number }

export interface Context {
  stage: 'prototype' | 'pre-production' | 'production' | null;
  deploy: 'manual' | 'pipeline' | null;
  artifact: 'commit' | 'image' | 'package' | null;
  plan: { protection: boolean | null; environments: boolean | null; codeScanning: boolean | null };
  roles: Record<string, string[]>;
  tier: number | null;
  profile: Record<string, string>;
}

export interface ManifestFact { path: string; kind: string; dependencies: number; lockfile: string | null; lockNote?: string }

export interface DockerFrom { image: string; line: number; pinned: 'digest' | 'tag' | 'none' | 'arg' }
export interface DockerfileFact { path: string; from: DockerFrom[]; user: string | null; userLine: number | null; stages: number; inherits: string | null; test: boolean }

export interface IacBackend { line: number; locking: boolean; encryption: boolean }
export interface IacFact { path: string; kind: 'terraform' | 'helm' | 'k8s' | 'compose'; lockfile: string | null; providers?: boolean; monitoringOnly?: boolean; backend: IacBackend | null; secrets?: (Loc & { name: string })[]; terminationGrace?: number }

export interface CiUse { action: string; ref: string; pinned: boolean; reusable: boolean; line: number }
export interface CiFact {
  path: string;
  system: 'github' | 'gitlab' | 'travis' | 'circleci' | 'jenkins' | 'bitbucket' | 'azure';
  triggers: string[];
  uses: CiUse[];
  permissions: 'top' | 'jobs' | 'partial' | 'none' | null;
  idToken: boolean;
  environments: { name: string; line: number }[];
  runs: { line: number; kinds: string[]; runsOn?: string | null; continueOnError?: boolean }[];
  secrets: string[];
  secretLines?: Record<string, number>;
  services: { image: string; line: number; job?: string }[];
  gatedTo?: string | null;
  untrustedCheckout?: { line: number } | null;
}

export interface SupervisorFact {
  kind: 'pm2' | 'systemd';
  path: string;
  line: number;
  name: string | null;
  user: string | null;
  userUnit: boolean;
  restartLimit: boolean;
  autorestartOff?: boolean;
  stopTimeout: string | null;
  logRotation: boolean;
  hardening: string[];
  homePaths: Loc[];
  nodeVersion: string | null;
}

export interface TestsFact {
  suites: { command: string; path: string }[];
  integration: { testcontainers: boolean; services: boolean; evidence: Loc[] };
}

export interface MongoFact {
  drivers: string[];
  uris: { path: string; line: number; credentials: boolean; tls: boolean; srv: boolean; sslmode?: string; connector?: boolean }[];
  indexes: Loc[];
  transactions: Loc[];
  writeConcern: Loc[];
  schemas: { path: string; sha256: string }[];
}

export interface HealthFact { path: string; line: number; route: string; failStatus: boolean | null; revision: boolean }

export interface PlatformCheck { path: string; line: number; kind: string }

export interface McpFact {
  defaultScopes: { path: string; line: number; write: boolean } | null;
  transportAuth: Loc | null;
  audit: Loc | null;
}

export interface RepoFacts {
  name: string;
  root: string;
  commit: string | null;
  roles: string[];
  guessedRoles?: string[];
  languages: Record<string, number>;
  manifests: ManifestFact[];
  dockerfiles: DockerfileFact[];
  podSecurity: Loc[];
  shellEntrypoints: (Loc & { script: string | null; exec: boolean | null; migrates?: boolean })[];
  history: { commits: number; shallow: boolean } | null;
  iac: IacFact[];
  ci: CiFact[];
  ci_lockfile: boolean;
  supervisor: SupervisorFact[];
  runtime: {
    nvmrc: string | null; engines: string | null; ciVersions: string[];
    pins: { ecosystem: string; version: string; path: string; line: number; floor: boolean }[];
    ciPins: { ecosystem: string; version: string; path: string; line: number; floor: boolean }[];
  };
  tests: TestsFact;
  openapi: (string | (Loc & { generated: true }))[];
  env_files: { path: string; ignored: boolean; example: boolean }[];
  update_bots: string[];
  update_bots_disabled: string[];
  load_tests: string[];
  migrations: { tool: string | null; folder: string | null; ignored: boolean; record: Loc | null };
  deploy: { runbooks: string[]; guides?: string[]; scripts: string[]; tags: boolean };
  platform: { card: string; step: string; path: string; line: number | null }[];
  mongo: MongoFact;
  health: HealthFact[];
  platformChecks: PlatformCheck[];
  config: {
    hardcoded: { path: string; line: number; kind: 'mongo-uri' | 'host' }[];
    envReads: { name: string; path: string; line: number }[];
    bootCheck: Loc | null;
  };
  logging: { libs: string[]; requestId: Loc | null; redaction: Loc | null };
  security: { rateLimits: (Loc & { gated?: boolean; definition?: boolean })[]; credentialLookups: Loc[] };
  shutdown: (Loc & { via?: 'handler' | 'server' })[];
  mcp: McpFact | null;
  protection: null;
  scanners: Record<string, unknown>;
}

export interface Facts {
  version: 2;
  generated: string;
  context: Context;
  repos: RepoFacts[];
  map: {
    links: { from: string; to: string; via: string; path: string; line: number }[];
    sharedSchemas: { repos: string[]; paths: string[]; identical: boolean }[];
  };
  plan?: import('./plan.d.mts').Plan;
}
