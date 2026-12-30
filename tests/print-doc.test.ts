import { describe, expect, it } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { DomFacts, WorkspaceFacts } from '../src/core/doc-check';
import { analysisFileName, pageCount, printDocument, towerSource, workspaceFactsOf, type DocPage } from '../src/cli/printDoc';

const load = async () => (await loadLibrary(['examples/dev-squad'])).workspace;

/** A page the DOM facts of which match the workspace facts, so every check but the PDF's passes. */
function domFor(facts: WorkspaceFacts, over: Partial<DomFacts> = {}): DomFacts {
  return {
    docError: undefined,
    buildingText: false,
    mainText: 'Intake Review FLOW//TOWER',
    layerTitles: facts.chapters.flatMap((c) => c.layerTitles),
    nodeLabels: facts.chapters.flatMap((c) => c.nodeLabels),
    hrefs: [],
    ids: [],
    control: { layers: facts.counts.layers, nodes: facts.counts.nodes, subTowers: facts.counts.subTowers },
    chapters: facts.towers,
    appendix: facts.files.map((key) => ({ key, printed: true })),
    charts: facts.chapters.map((c) => ({ towerId: c.towerId, count: 6 })),
    ...over,
  };
}

/** A fake page: it records the calls the print makes, and answers with the given facts and PDF bytes. */
function fakePage(dom: DomFacts, bytes: Buffer, calls: string[]): DocPage {
  return {
    goto: async () => { calls.push('goto'); },
    waitForSelector: async () => { calls.push('waitForSelector'); },
    evaluate: async () => { calls.push('evaluate'); return dom; },
    emulateMedia: async () => { calls.push('emulateMedia'); },
    pdf: async () => { calls.push('pdf'); return bytes; },
  };
}

/** A PDF body with `pages` page objects: a tower prints at least one page per chapter and layer. */
const pdfWithPages = (pages: number) => Buffer.from('%PDF-1.4 ' + '/Type /Page '.repeat(pages) + '/Type /Pages');

describe('pageCount', () => {
  it('counts /Type /Page objects and not /Type /Pages', () => {
    const bytes = Buffer.from('/Type /Page /Type /Page /Type /Pages /Type /Page>>');
    expect(pageCount(bytes)).toBe(3);
  });
});

describe('workspaceFactsOf', () => {
  it('lists the root tower first and once, and no files at level 2', async () => {
    const ws = await load();
    const root = ws.projects[0];
    const facts = workspaceFactsOf(ws, root, 2);
    expect(facts.towerId).toBe(root);
    expect(facts.towers[0]).toBe(root);
    expect(new Set(facts.towers).size).toBe(facts.towers.length);
    expect(facts.files).toEqual([]);
  });

  it('lists the referenced files at level 3', async () => {
    const ws = await load();
    expect(workspaceFactsOf(ws, ws.projects[0], 3).files.length).toBeGreaterThan(0);
  });

  it('names the library as the tower at level 4', async () => {
    const ws = await load();
    expect(workspaceFactsOf(ws, ws.projects[0], 4).towerId).toBe('library');
  });
});

describe('printDocument', () => {
  it('passes every check, and returns the PDF bytes, after printing in print media', async () => {
    const ws = await load();
    const towerId = ws.projects[0];
    const facts = workspaceFactsOf(ws, towerId, 2);
    const bytes = pdfWithPages(200);
    const calls: string[] = [];
    const out = await printDocument(fakePage(domFor(facts), bytes, calls), 'http://x/', towerSource(facts), 1000);
    expect(out.failed).toEqual([]);
    expect(out.bytes).toBe(bytes);
    expect(calls.indexOf('emulateMedia')).toBeGreaterThan(-1);
    expect(calls.indexOf('emulateMedia')).toBeLessThan(calls.indexOf('pdf'));
  });

  it('reports a failed check when the page shows a render error', async () => {
    const ws = await load();
    const towerId = ws.projects[0];
    const facts = workspaceFactsOf(ws, towerId, 2);
    const out = await printDocument(fakePage(domFor(facts, { docError: 'boom' }), pdfWithPages(200), []), 'http://x/', towerSource(facts), 1000);
    expect(out.failed.length).toBeGreaterThan(0);
    expect(out.failed.map((f) => f.name)).toContain('document rendered');
  });
});

describe('analysisFileName', () => {
  it('slugs the project and job, and falls back to analysis.pdf with neither', () => {
    const view = { source: 's', range: [0, 1] as [number, number], hidden: [], query: '' };
    expect(analysisFileName({ ...view, project: 'Dev Squad', job: 'Run #4' })).toBe('analysis-dev-squad-run-4.pdf');
    expect(analysisFileName({ ...view, project: null, job: null })).toBe('analysis.pdf');
  });
});
