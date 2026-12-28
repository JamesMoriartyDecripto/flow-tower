import { sankeyLinkHorizontal, type SankeyNode, type SankeyLink } from 'd3-sankey';
import { Chart, CHAR_PX, Mark, NARROW, fitText } from './Chart';
import { layoutFlow, type FlowItem, type FlowLink, type FlowNode } from './flowModel';

type Node<T> = SankeyNode<FlowNode<T>, FlowLink<T>>;
type Band<T> = SankeyLink<FlowNode<T>, FlowLink<T>>;
type Line = { y: number; text: string };
type Placed = { key: string; x: number; anchor: 'start' | 'end'; big: boolean; lines: Line[] };

function oneLine(name: string, value: string, room: number): string {
  const whole = `${name} ${value}`;
  if (fitText(whole, room) === whole) return whole;
  if (fitText(value, room) !== value) return fitText(name, room);
  const cut = fitText(name, room - (value.length + 1) * CHAR_PX);
  return cut ? `${cut} ${value}` : value;
}

/** Places the label of each node beside it: left of the first stage, right of the others, cut to the room it has. */
export function placeLabels<T>(
  nodes: Node<T>[],
  stages: number,
  edges: { left: number; right: number; width: number },
  text: (value: number) => string,
): Placed[] {
  const sideRoom = edges.width >= NARROW ? 20 : 0;
  return nodes.map((node): Placed => {
    const big = node.y1! - node.y0! >= 30;
    const mid = (node.y0! + node.y1!) / 2;
    const first = node.stage === 0;
    const x = first ? node.x0! - 6 : node.x1! + 6;
    const next = nodes.find((n) => n.stage === node.stage + 1);
    const room = first
      ? edges.left - 6 + sideRoom
      : node.stage === stages - 1
        ? edges.right - 6 + sideRoom
        : (next?.x0 ?? edges.width - edges.right) - node.x1! - 8;
    const value = text(node.value ?? 0);
    const fitted = (s: string) => fitText(s, room);
    const whole = (s: string) => (fitted(s) === s ? s : '');
    const lines = big
      ? [
          { y: mid - 2, text: fitted(node.name) },
          { y: mid + 12, text: whole(value) },
        ]
      : [{ y: mid + 4, text: oneLine(node.name, value, room) }];
    return { key: node.id, x, anchor: first ? 'end' : 'start', big, lines };
  });
}

/** Moves small labels down so that their lines are at least 15px apart, within each column of labels (same `x`). */
export function spread(labels: Placed[]): Placed[] {
  const columns = new Map<number, Placed[]>();
  for (const label of labels) columns.set(label.x, [...(columns.get(label.x) ?? []), label]);
  return [...columns.values()].flatMap((column) => {
    let prev = -Infinity;
    return column
      .sort((a, b) => a.lines[0].y - b.lines[0].y)
      .map((label) => {
        const dy = label.big ? 0 : Math.max(0, prev + 15 - label.lines[0].y);
        prev = label.lines[0].y + dy + (label.big ? 12 : 0);
        return { ...label, lines: label.lines.map((l) => ({ ...l, y: l.y + dy })) };
      });
  });
}

/** A Sankey of `items` through `orders`: bands coloured by who started them, then the nodes, then their labels. */
export function FlowChart<T>({
  label,
  items,
  orders,
  nodeColor,
  text,
  height,
  onPick,
}: {
  label: string;
  items: FlowItem<T>[];
  orders: string[][];
  nodeColor: (node: FlowNode<T>) => string;
  text: (value: number) => string;
  height: number;
  onPick: (sources: T[]) => void;
}) {
  return (
    <Chart label={label} height={height}>
      {(width) => {
        const [left, right] = width < NARROW ? [70, 90] : [90, 120];
        const graph = layoutFlow(items, orders, { width, height, left, right });
        const nodes = graph.nodes as Node<T>[];
        const placed = placeLabels(nodes, orders.length, { left, right, width }, text);
        const sides = spread(placed);
        return (
          <>
            {(graph.links as Band<T>[]).map((link, i) => (
              <Mark key={i} tip={`${link.item.path.join(' → ')}: ${text(link.item.value)}`} onPick={() => onPick(link.item.sources)}>
                <path
                  d={sankeyLinkHorizontal<FlowNode<T>, FlowLink<T>>()(link) ?? ''}
                  fill="none"
                  stroke={link.item.color}
                  strokeWidth={Math.max(1, link.width ?? 0)}
                  opacity={link.item.strong ? 0.75 : 0.38}
                />
              </Mark>
            ))}
            {nodes.map((node) => (
              <Mark
                key={node.id}
                tip={`${node.name}: ${text(node.value ?? 0)}`}
                onPick={() => onPick([...new Set(node.items.flatMap((it) => it.sources))])}
              >
                <rect x={node.x0} y={node.y0} width={node.x1! - node.x0!} height={node.y1! - node.y0!} fill={nodeColor(node)} />
              </Mark>
            ))}
            {sides.map((p) =>
              p.lines.map((line, j) => (
                <text
                  key={`${p.key}-${j}`}
                  x={p.x}
                  y={line.y}
                  textAnchor={p.anchor}
                  fill="var(--white)"
                  stroke="var(--bg)"
                  strokeWidth={5}
                  paintOrder="stroke"
                >
                  {line.text}
                </text>
              )),
            )}
          </>
        );
      }}
    </Chart>
  );
}
