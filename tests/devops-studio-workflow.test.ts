import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkGrounded, checkWorkflow } from '../examples/devops-studio/scripts/check-grounded.mjs';

const report = (today: string, target: string) =>
  `# Going to production: x\n\n## Summary\n\nok\n\n## DevOps workflow\n\n### Today\n\n\`\`\`mermaid\n${today}\n\`\`\`\n\n### Target for production\n\n\`\`\`mermaid\n${target}\n\`\`\`\n\n## Launch plan\n`;

const today = 'flowchart LR\n  subgraph code["Code"]\n  a["Commit"]:::manual --> b("CI checks"):::auto\n  end\n  b -->|green| c{"Review"}:::missing\n  classDef auto fill:#d7f0dd\n  classDef manual fill:#fff1c2\n  classDef missing fill:#fde2e2';
const target = today.replace(':::missing', ':::manual');

describe('checkWorkflow', () => {
  it('accepts good diagrams', { timeout: 20000 }, () => {
    const text = report(today, target);
    expect(checkWorkflow(text)).toEqual([]);
    const r = checkGrounded(text, { repos: [] });
    expect(r.ok).toBe(true);
    expect(r.workflow).toEqual([]);
  });

  it('flags a missing section', { timeout: 20000 }, () => {
    const text = '# Going to production: x\n\n## Summary\n\nok\n';
    expect(checkWorkflow(text)).toEqual(['no DevOps workflow section']);
    expect(checkGrounded(text, { repos: [] }).ok).toBe(false);
  });

  it('flags a missing Target subsection', { timeout: 20000 }, () => {
    const text = report(today, target).replace('### Target for production', '### Other');
    expect(checkWorkflow(text)).toContain('no Target diagram');
  });

  it('flags a missing mermaid block', { timeout: 20000 }, () => {
    const text = report(today, target).replace('```mermaid\n' + today + '\n```', 'text');
    expect(checkWorkflow(text)).toContain('Today: no mermaid block');
  });

  it('flags a non-flowchart', { timeout: 20000 }, () => {
    expect(checkWorkflow(report(today.replace('flowchart LR', 'sequenceDiagram'), target))).toContain('Today: not a flowchart');
  });

  it('flags a node with no kind', { timeout: 20000 }, () => {
    expect(checkWorkflow(report(today + '\n  x["Deploy"]', target))).toContain('Today: node x has no kind');
  });

  it('flags an unknown kind', { timeout: 20000 }, () => {
    expect(checkWorkflow(report(today + '\n  x["Deploy"]:::red', target))).toContain('Today: node x has unknown kind red');
  });

  it('flags a missing step in the target', { timeout: 20000 }, () => {
    expect(checkWorkflow(report(today, today))).toContain('Target: missing step c');
  });

  it('checks nodes whose id starts with a keyword', { timeout: 20000 }, () => {
    const t = 'flowchart LR\n  endpoint["API"] --> styleguide["Lint"]:::auto\n  end2["x"]:::manual';
    const problems = checkWorkflow(report(t, t));
    expect(problems).toContain('Today: node endpoint has no kind');
    expect(problems.join('\n')).not.toMatch(/styleguide|end2/);
    expect(checkWorkflow(report(t + '\n  end', t))).toEqual(problems);
  });

  it('skips findings files', { timeout: 20000 }, () => {
    const r = checkGrounded('# CI/CD findings\n\nno section', { repos: [] });
    expect(r.workflow).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('reads a CRLF report', { timeout: 20000 }, () => {
    expect(checkWorkflow(report(today, target).replace(/\n/g, '\r\n'))).toEqual([]);
  });

  it('checks a report that starts with a BOM and blank lines', { timeout: 20000 }, () => {
    const r = checkGrounded('\uFEFF\n\n# Going to production: x\n\nno section\n', { repos: [] });
    expect(r.workflow).toEqual(['no DevOps workflow section']);
    expect(r.ok).toBe(false);
  });

  it('prints the problem from the CLI', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'wf-'));
    writeFileSync(join(dir, 'report.md'), '# Going to production: x\n\n## Summary\n\nok\n');
    writeFileSync(join(dir, 'facts.json'), '{"repos":[]}');
    const r = spawnSync('node', ['examples/devops-studio/scripts/check-grounded.mjs', join(dir, 'report.md'), join(dir, 'facts.json')], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('workflow: no DevOps workflow section');
  });
});
