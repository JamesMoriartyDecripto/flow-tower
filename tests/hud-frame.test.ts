import { afterEach, beforeEach, describe, expect, it } from 'vitest';

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };

const box = (left: number, top: number, width: number, height: number): Box =>
  ({ left, top, right: left + width, bottom: top + height, width, height });

// The store reads location at import time, so stub it before loading hudFrame (node has no window).
globalThis.location = { search: '' } as unknown as Location;
const { freeRect } = await import('../src/app/scene/hudFrame');

// Stub the DOM: each selector maps to a box; unknown selectors match nothing.
function stubPanels(panels: Record<string, Box>) {
  globalThis.document = {
    querySelector: (sel: string) => (sel in panels ? { getBoundingClientRect: () => panels[sel] } : null),
  } as unknown as Document;
}

const hadDocument = 'document' in globalThis;
const savedDocument = globalThis.document;

describe('freeRect', () => {
  beforeEach(() => stubPanels({}));
  afterEach(() => {
    if (hadDocument) globalThis.document = savedDocument;
    else delete (globalThis as { document?: Document }).document;
  });

  it('ignores a hidden 0x0 layernav', () => {
    stubPanels({ '.layernav': box(0, 0, 0, 0) });
    expect(freeRect(390, 844)).toEqual({ left: 16, top: 16, right: 374, bottom: 828, w: 358, h: 812 });
  });

  it('treats a full-width sheet as a bottom limit only', () => {
    stubPanels({ '.topbar': box(0, 0, 390, 60), '.inspector': box(0, 500, 390, 344) });
    expect(freeRect(390, 844)).toEqual({ left: 16, top: 76, right: 374, bottom: 484, w: 358, h: 408 });
  });

  it('keeps the scene clear of the trace detail panel on the left and the time bar below', () => {
    stubPanels({ '.trace-detail': box(0, 60, 300, 700), '.trace-time': box(0, 780, 1280, 220) });
    expect(freeRect(1280, 1000)).toMatchObject({ left: 316, top: 16, bottom: 764 });
  });

  it('keeps the scene clear of the replay feed on the right', () => {
    stubPanels({ '.trace-detail': box(0, 0, 400, 800), '.trace-feed': box(720, 0, 280, 800) });
    expect(freeRect(1000, 800, 0.12)).toMatchObject({ left: 416, right: 704 });
  });

  it('uses the whole canvas when the panels leave less than the default minimum share', () => {
    stubPanels({ '.trace-detail': box(0, 0, 400, 800), '.trace-feed': box(720, 0, 280, 800) });
    expect(freeRect(1000, 800)).toEqual({ left: 0, top: 0, right: 1000, bottom: 800, w: 1000, h: 800 });
  });

  it('limits only the bottom for a replay feed that is a sheet', () => {
    stubPanels({ '.trace-feed': box(0, 600, 1000, 200) });
    expect(freeRect(1000, 800)).toMatchObject({ left: 16, right: 984, bottom: 584 });
  });

  it('still limits the left side for a narrow layernav', () => {
    stubPanels({ '.layernav': box(0, 0, 240, 844) });
    expect(freeRect(1280, 800).left).toBe(256);
  });
});
