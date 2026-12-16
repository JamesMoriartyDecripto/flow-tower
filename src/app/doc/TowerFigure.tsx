import { Svg } from './DocParts';

/**
 * The 3D figure at the start of a chapter: the tower as the dashboard shows its stacked layers, drawn as a
 * vector view. A tower without a drawing keeps its place as a visible placeholder, never a silent gap.
 */
export function TowerFigure({ towerTitle, layers, markup }: { towerTitle: string; layers: number; markup?: string }) {
  const caption = `3D view — ${towerTitle} (${layers} layers)`;
  return (
    <figure className="tower-figure">
      {markup
        ? <Svg className="tower-plate corners" markup={markup} />
        : <div className="tower-missing">3D view unavailable</div>}
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
