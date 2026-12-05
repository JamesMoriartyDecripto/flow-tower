// The one table of ecosystems every detector reads. Data only: add a language here, not in each detector.
// migrations: an entry with `path` and `dep` needs both; the others match on either one alone.
// tools: the runtime's name in .tool-versions and mise.toml.
export const ECOSYSTEMS = [
  {
    id: 'node',
    sources: ['js', 'ts', 'mjs', 'cjs', 'jsx', 'tsx'],
    manifests: ['package.json'],
    locks: ['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock', 'bun.lockb'],
    tools: ['nodejs', 'node'],
    pins: [{ file: '.nvmrc' }, { file: '.node-version' }],
    ci: [/\bnode-version:/],
    migrations: [
      { tool: 'prisma', path: /(^|\/)prisma\/migrations\// },
      { tool: 'knex', path: /(^|\/)migrations\//, dep: 'knex' },
      { tool: 'typeorm', path: /(^|\/)migrations\//, dep: 'typeorm' },
      { tool: 'drizzle', path: /(^|\/)drizzle\/\d{4}_/ },
      { tool: 'sequelize', dep: 'sequelize-cli' },
      { tool: 'migrate-mongo', path: /(^|\/)migrate-mongo-config\.js$/ },
      { tool: 'node-pg-migrate', dep: 'node-pg-migrate' },
    ],
  },
  {
    id: 'python',
    sources: ['py'],
    manifests: ['pyproject.toml', 'requirements.txt', 'Pipfile', 'setup.py'],
    locks: ['uv.lock', 'poetry.lock', 'pdm.lock', 'Pipfile.lock'],
    tools: ['python'],
    pins: [{ file: '.python-version' }, { file: 'pyproject.toml', re: /requires-python\s*=\s*["']([^"']+)/, floor: true }],
    ci: [/\bpython-version:/],
    migrations: [
      { tool: 'alembic', path: /(^|\/)alembic\.ini$|\/alembic\/versions\/|\/migrations\/versions\// },
      { tool: 'django', path: /\/migrations\/0001_[^/]+\.py$/ },
    ],
  },
  {
    id: 'go',
    sources: ['go'],
    manifests: ['go.mod'],
    locks: ['go.sum'],
    tools: ['golang', 'go'],
    pins: [{ file: 'go.mod', re: /^go (\d+\.\d+)/, floor: true }, { file: 'go.mod', re: /^toolchain go(\S+)/ }],
    ci: [/\bgo-version:/],
    migrations: [
      { tool: 'golang-migrate', dep: 'github.com/golang-migrate' },
      { tool: 'goose', dep: 'github.com/pressly/goose' },
      { tool: 'atlas', path: /(^|\/)atlas\.hcl$/ },
    ],
  },
  {
    id: 'ruby',
    sources: ['rb'],
    manifests: ['Gemfile'],
    locks: ['Gemfile.lock'],
    tools: ['ruby'],
    pins: [{ file: '.ruby-version' }],
    ci: [/\bruby-version:/],
    migrations: [{ tool: 'rails', path: /(^|\/)db\/migrate\// }],
  },
  {
    id: 'jvm',
    sources: ['java', 'kt', 'kts', 'scala', 'groovy'],
    manifests: ['pom.xml', 'build.gradle', 'build.gradle.kts'],
    locks: ['gradle.lockfile', 'gradle/verification-metadata.xml'],
    tools: ['java'],
    pins: [{ file: '.java-version' }, { file: '.sdkmanrc', re: /^java=(\S+)/ }],
    ci: [/\bjava-version:/],
    migrations: [
      { tool: 'flyway', path: /\/db\/migration\/V\d+/ },
      // The dependency match stops at '-', so 'flyway' alone would miss org.flywaydb and flyway-core.
      { tool: 'flyway', dep: 'flywaydb' },
      { tool: 'liquibase', dep: 'liquibase' },
      { tool: 'liquibase', path: /db\.changelog/ },
    ],
  },
  {
    id: 'elixir',
    sources: ['ex', 'exs'],
    manifests: ['mix.exs'],
    locks: ['mix.lock'],
    tools: ['elixir'],
    pins: [],
    ci: [/\belixir-version:/],
    migrations: [{ tool: 'ecto', path: /priv\/repo\/migrations\// }],
  },
  {
    id: 'php',
    sources: ['php'],
    manifests: ['composer.json'],
    locks: ['composer.lock'],
    tools: ['php'],
    pins: [{ file: 'composer.json', re: /"php"\s*:\s*"([^"]+)"/, floor: true }],
    ci: [/\bphp-version:/],
    migrations: [
      { tool: 'laravel', path: /(^|\/)database\/migrations\// },
      { tool: 'doctrine', path: /\/migrations\/Version\d+\.php$/ },
    ],
  },
  {
    id: 'dotnet',
    sources: ['cs', 'fs', 'vb'],
    manifests: ['*.csproj'],
    locks: ['packages.lock.json'],
    tools: ['dotnet'],
    pins: [{ file: 'global.json', re: /"version"\s*:\s*"([^"]+)"/ }],
    ci: [/\bdotnet-version:/],
    migrations: [{ tool: 'ef', path: /\/Migrations\/\d{14}_[^/]+\.cs$/ }],
  },
  {
    id: 'rust',
    sources: ['rs'],
    manifests: ['Cargo.toml'],
    locks: ['Cargo.lock'],
    tools: ['rust'],
    pins: [{ file: 'rust-toolchain', re: /(?:^|channel\s*=\s*["'])(\d[\w.]*)/ }, { file: 'rust-toolchain.toml', re: /channel\s*=\s*["']([^"']+)/ }],
    ci: [],
    migrations: [{ tool: 'sqlx', path: /(^|\/)migrations\/\d/ }, { tool: 'diesel', path: /(^|\/)migrations\/\d/ }],
  },
];

const TEST_DIR = /^(tests?|testing|__tests__|fixtures|__mocks__|testdata)$|[-_]tests$/;
// These names also hold product code (a spec folder of API docs, a playwright package), so source folders veto them.
const WEAK_TEST_DIR = /^(spec|e2e|cypress|playwright)$/;
const SOURCE_DIR = /^(src|lib|app|pkg|internal)$/;
const TEST_FILE = /\.(test|spec)\.|_test\.go$|^test_.*\.py$|_test\.py$|[a-z0-9]Test\.java$|[a-z0-9]Tests\.cs$|_spec\.rb$|^test[-_]/;

// Colocated test files are tests too: a folder name alone missed them.
export function isTestPath(path) {
  const parts = path.split('/');
  const file = parts[parts.length - 1];
  if (/^(openapi|swagger)\./i.test(file)) return false;
  const dirs = parts.slice(0, -1);
  // A source folder anywhere on the path makes a weak name product code (src/e2e/x.ts, playwright/src/server.ts).
  const product = dirs.some((s) => SOURCE_DIR.test(s));
  return dirs.some((s) => TEST_DIR.test(s) || (!product && WEAK_TEST_DIR.test(s))) || TEST_FILE.test(file);
}
