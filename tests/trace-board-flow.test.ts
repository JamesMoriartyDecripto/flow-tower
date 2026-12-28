import { createElement as h } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { foldStage, layoutFlow, type FlowItem } from '../src/app/trace/board/flowModel';
import { FlowChart, placeLabels, spread } from '../src/app/trace/board/FlowChart';

const items: FlowItem<string>[] = [
  { path: ['coder', 'build', 'api'], value: 30, color: 'red', strong: true, sources: ['a'] },
  { path: ['coder', 'build', 'web'], value: 10, color: 'red', strong: false, sources: ['b'] },
  { path: ['judge', 'build', 'api'], value: 20, color: 'blue', strong: true, sources: ['c'] },
  { path: ['judge', 'test', 'api'], value: 20, color: 'blue', strong: true, sources: ['c'] },
];
const orders = [
  ['coder', 'judge'],
  ['build', 'test'],
  ['api', 'web'],
];
const box = { width: 800, height: 400, left: 90, right: 120 };

describe('flow layout', () => {
  it('gives every stage the same total height', () => {
    const graph = layoutFlow(items, orders, box);
    const totals = [0, 1, 2].map((stage) =>
      graph.nodes.filter((n) => n.stage === stage).reduce((sum, n) => sum + (n.y1! - n.y0!), 0),
    );
    expect(totals[0]).toBeCloseTo(totals[1]);
    expect(totals[1]).toBeCloseTo(totals[2]);
  });

  it('keeps an item at the same height as it enters and leaves a middle node', () => {
    const graph = layoutFlow(items, orders, box);
    const idOf = (end: string | { id: string }) => (typeof end === 'string' ? end : end.id);
    const into = graph.links.find((l) => l.item === items[0] && idOf(l.target) === '1 build')!;
    const out = graph.links.find((l) => l.item === items[0] && idOf(l.source) === '1 build')!;
    expect(into.y1).toBeCloseTo(out.y0!);
  });

  it('leaves out a name that has no item', () => {
    const graph = layoutFlow(items, [orders[0], ['build', 'docs', 'test'], orders[2]], box);
    expect(graph.nodes.map((n) => n.id)).not.toContain('1 docs');
    expect(graph.nodes.map((n) => n.id)).toContain('1 test');
  });

  it('gives no node and no error for an empty list', () => {
    const graph = layoutFlow([], orders, box);
    expect(graph.nodes).toEqual([]);
    expect(graph.links).toEqual([]);
  });

  it('does not change the items it is given', () => {
    const before = JSON.stringify(items);
    layoutFlow(items, orders, box);
    expect(JSON.stringify(items)).toBe(before);
  });
});

describe('foldStage', () => {
  it('keeps the largest names, folds the rest into other and keeps the sum and sources', () => {
    const more: FlowItem<string>[] = [
      ...items,
      { path: ['coder', 'docs', 'web'], value: 5, color: 'red', strong: false, sources: ['e'] },
      { path: ['judge', 'docs', 'api'], value: 4, color: 'blue', strong: true, sources: ['d'] },
    ];
    const folded = foldStage(more, 1, 2, 'rest');
    const names = [...new Set(folded.map((it) => it.path[1]))];
    expect(names.sort()).toEqual(['build', 'rest']);
    const total = folded.reduce((sum, it) => sum + it.value, 0);
    expect(total).toBe(89);
    const merged = folded.find((it) => it.path[1] === 'rest' && it.path[0] === 'judge' && it.path[2] === 'api');
    expect(merged?.value).toBe(24);
    expect(merged?.sources.sort()).toEqual(['c', 'd']);
  });
});

describe('placeLabels', () => {
  const longName = 'Did not finish the long migration review';
  const tiny: FlowItem<string>[] = [
    { path: ['coder', longName, 'api'], value: 1, color: 'red', strong: false, sources: ['a'] },
    { path: ['coder', 'build', 'api'], value: 99, color: 'red', strong: true, sources: ['b'] },
  ];
  const tinyOrders = [['coder'], ['build', longName], ['api']];
  const label = (width: number) => {
    const left = width < 560 ? 70 : 90;
    const right = width < 560 ? 90 : 120;
    const graph = layoutFlow(tiny, tinyOrders, { width, height: 400, left, right });
    const placed = placeLabels(graph.nodes as never[], 3, { left, right, width }, (v) => `$${v}`);
    return placed.find((p) => p.key.endsWith(longName))!.lines[0].text;
  };

  it('keeps the whole value of a small node with a long name at 740px', () => {
    const text = label(740);
    expect(text.endsWith(' $1')).toBe(true);
    expect(text.length).toBeLessThan(`${longName} $1`.length);
  });

  it('keeps the whole value of a small node with a long name at 330px', () => {
    const text = label(330);
    expect(text.endsWith('$1')).toBe(true);
    expect(text.length).toBeLessThan(`${longName} $1`.length);
  });
});

describe('middle labels', () => {
  const longName = 'Did not finish the long migration review';
  const bigOrders = [['coder'], [longName, 'build'], ['api']];
  const valueLine = (width: number, value: number) => {
    const big: FlowItem<string>[] = [
      { path: ['coder', longName, 'api'], value, color: 'red', strong: true, sources: ['a'] },
      { path: ['coder', 'build', 'api'], value: 40, color: 'red', strong: true, sources: ['b'] },
    ];
    const left = width < 560 ? 70 : 90;
    const right = width < 560 ? 90 : 120;
    const graph = layoutFlow(big, bigOrders, { width, height: 400, left, right });
    const placed = placeLabels(graph.nodes as never[], 3, { left, right, width }, (v) => `$${v}`);
    return placed.find((p) => p.key.endsWith(longName))!.lines[1].text;
  };

  it('keeps the value of a big middle node whole when it fits', () => {
    expect(valueLine(740, 60)).toBe('$60');
  });

  it('writes a middle value whole or not at all, never cut', () => {
    const text = valueLine(330, 123456789);
    expect(['', '$123456789']).toContain(text);
  });
});

describe('spread', () => {
  const small = (key: string, x: number, y: number) => ({
    key,
    x,
    anchor: 'start' as const,
    big: false,
    lines: [{ y, text: key }],
  });

  it('leaves small labels in two columns alone when they are at the same height', () => {
    const placed = spread([small('middle', 200, 100), small('last', 400, 100)]);
    expect(placed.map((p) => p.lines[0].y)).toEqual([100, 100]);
  });

  it('still pushes apart small labels that share a column', () => {
    const placed = spread([small('a', 200, 100), small('b', 200, 105)]);
    expect(placed.find((p) => p.key === 'b')!.lines[0].y).toBe(115);
  });
});

describe('FlowChart markup', () => {
  it('draws one button per node with its value in the name', () => {
    const html = renderToStaticMarkup(
      h(FlowChart<string>, {
        label: 'flow',
        items,
        orders,
        nodeColor: () => '#888',
        text: (v: number) => `$${v}`,
        height: 300,
        onPick: () => {},
      }),
    );
    expect(html).toContain('aria-label="coder: $40"');
    expect(html).toContain('aria-label="build: $60"');
  });
});
