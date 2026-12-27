import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, type PerspectiveCamera } from 'three';
import type { CameraControls } from '@react-three/drei';
import type { TowerLayout } from '../layout';
import { useLive } from '../live';
import { useHub } from '../hud/Hub';
import { usePrefs } from '../settings';
import { useStore } from '../store';
import { layerGroups } from './chips';
import { keepAlive } from './frameBudget';

/**
 * The 3D view lives in the free area between the HUD panels, not behind them. The camera's projection
 * is shifted (setViewOffset) so its center sits in the middle of that area: every framing, click and
 * chip stays consistent, and opening a panel just slides the scene over instead of covering it.
 */

export interface FreeRect { left: number; top: number; right: number; bottom: number; w: number; h: number }

const MARGIN = 16;

/** The visible area not covered by HUD panels, in CSS pixels of the canvas. */
export function freeRect(width: number, height: number): FreeRect {
  // A hidden panel (display: none) reports a 0x0 box at 0,0: it is not on screen, so it is no panel at all.
  const box = (sel: string) => {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? r : undefined;
  };
  const navBox = box('.layernav');
  // The node list holds the inspector's place on the right while no node is selected, and the open tower
  // card holds it at Tower overview. A reduced card is only a title bar, so the scene keeps the full width.
  const inspectorBox = box('.inspector') ?? box('.nodelist') ?? box('.towerinfo:not(.reduced)');
  const feedBox = box('.livefeed');
  // A panel nearly as wide as the window is a bottom sheet: it does not limit the sides, only the bottom.
  const isSheet = (b?: DOMRect) => !!b && b.width > width * 0.8;
  const sheetTops = [navBox, inspectorBox, feedBox].filter(isSheet).map((b) => b!.top);
  const side = (b?: DOMRect) => (isSheet(b) ? undefined : b);
  const nav = side(navBox);
  const inspector = side(inspectorBox);
  const feed = side(feedBox);
  // The live feed docks on the right; with the inspector open it moves next to it, low on the screen:
  // then it only limits the area from below.
  const feedBelow = !!(feed && inspector);
  // The trace space's detail panel sits on the left, its charts on the right, its time bar below.
  const detail = side(box('.trace-detail'));
  const charts = side(box('.trace-charts'));
  const left = Math.max(nav?.right ?? 0, detail?.right ?? 0) + MARGIN;
  const right = Math.min(width, inspector?.left ?? width, charts?.left ?? width, feed && !feedBelow ? feed.left : width) - MARGIN;
  const top = (box('.topbar')?.bottom ?? 0) + MARGIN;
  const bottom = Math.min(height, box('.controls')?.top ?? height, box('.trace-time')?.top ?? height, feedBelow ? feed.top : height, ...sheetTops) - MARGIN;
  // Never let panels squeeze the scene into a sliver (tiny windows): fall back to the full canvas.
  if (right - left < width * 0.3 || bottom - top < height * 0.3) return { left: 0, top: 0, right: width, bottom: height, w: width, h: height };
  return { left, top, right, bottom, w: right - left, h: bottom - top };
}

/** How much farther the camera must sit so content framed for the full canvas fits the free area. */
export function fitScale(width: number, height: number) {
  const r = freeRect(width, height);
  return Math.max(width / r.w, height / r.h);
}

const world = new Vector3();
const target = new Vector3();
const position = new Vector3();

const corner = new Vector3();

/** Screen-space size of the visible nodes (focused layer, or every layer), in CSS pixels. */
function contentExtent(camera: PerspectiveCamera, size: { width: number; height: number }, layout: TowerLayout, layerIds: string[]) {
  const focused = useStore.getState().focusedLayer;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  layerIds.forEach((id, i) => {
    if (focused !== undefined && i !== focused) return;
    const group = layerGroups.get(id);
    if (!group?.visible) return;
    for (const b of Object.values(layout.layers[i]?.nodes ?? {})) {
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        corner.set(b.x + (dx * b.w) / 2, 0.2, b.z + (dz * b.d) / 2).applyMatrix4(group.matrixWorld).project(camera);
        const sx = ((corner.x + 1) / 2) * size.width;
        const sy = ((1 - corner.y) / 2) * size.height;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
    }
  });
  return x1 > x0 ? { w: x1 - x0, h: y1 - y0 } : undefined;
}

export function useHudFrame(controls: React.RefObject<CameraControls | null>, layout: TowerLayout, layerIds: string[], restOf: (i: number) => { x: number; y: number; z: number }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const selected = useStore((s) => s.selected);
  const listing = useStore((s) => !s.selected && s.focusedLayer !== undefined);
  // The open tower card at overview is a right panel too: opening, reducing or hiding it re-frames.
  // Hooks are all called up front so the combined value stays a plain boolean.
  const overviewCard = useStore((s) => !s.selected && s.focusedLayer === undefined);
  const towerInfo = usePrefs((s) => s.towerInfo);
  const hubOpen = useHub((s) => s.open);
  const card = overviewCard && towerInfo && !hubOpen;
  const feedOpen = useLive((s) => s.feedOpen);
  const scale = usePrefs((s) => s.uiScale);
  const goal = useRef({ x: 0, y: 0 });
  // Distance chosen by the user before panels forced a zoom-out (restored when they close).
  const autoBase = useRef<number>(undefined);
  const focusedLayer = useStore((st) => st.focusedLayer);
  const viewNonce = useStore((st) => st.viewNonce);
  const view = useStore((st) => st.view);
  useEffect(() => { autoBase.current = undefined; lastRect.current = ''; }, [focusedLayer, viewNonce, view]);
  const cur = useRef({ x: 0, y: 0 });
  // Panels and window size at the last fit: selecting another node with the same panels open must not zoom.
  const lastRect = useRef('');

  // Panels open, close or resize: aim the projection center at the middle of the free area.
  useEffect(() => {
    const measure = (settled: boolean) => {
      const r = freeRect(size.width, size.height);
      goal.current = { x: size.width / 2 - (r.left + r.w / 2), y: size.height / 2 - (r.top + r.h / 2) };
      // Panels opened or closed: fit what is on screen (the focused layer, or the whole tower) into the
      // free area. Zoom out only when it no longer fits, and come back to the user's distance when it
      // fits again. Angle and target stay as the user left them. Only once panels finished sliding in.
      const ctl = controls.current;
      // Only a panel opening or closing (or a resize) re-fits the zoom: moving between nodes keeps the
      // distance the user zoomed to. Keyed on which panels are open, not on their measured boxes, which
      // are still moving while a panel slides in.
      const key = `${size.width}x${size.height}@${scale}|${selected ? 'inspector' : listing ? 'nodes' : card ? 'card' : ''}|${feedOpen ? 'feed' : ''}`;
      const changed = settled && key !== lastRect.current;
      if (settled) lastRect.current = key;
      // With a node selected, the selection framing below sets the distance.
      const ext = changed && ctl && !selected ? contentExtent(camera, size, layout, layerIds) : undefined;
      if (ctl && ext) {
        const need = Math.max(ext.w / (r.w * 0.94), ext.h / (r.h * 0.94));
        if (need > 1.03) {
          autoBase.current ??= ctl.distance;
          ctl.dollyTo(ctl.distance * need, true);
        } else if (autoBase.current !== undefined && need < 0.97) {
          const d = Math.max(autoBase.current, ctl.distance * need);
          ctl.dollyTo(d, true);
          if (d === autoBase.current) autoBase.current = undefined;
        }
      }
      keepAlive(600);
      invalidate();
    };
    // Panels mount (and slide in) after this render: measure once they are laid out.
    const t = [setTimeout(() => measure(false), 0), setTimeout(() => measure(true), 300)];
    return () => t.forEach(clearTimeout);
  }, [size.width, size.height, selected, listing, card, feedOpen, scale, invalidate]);

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-dt * 8);
    const c = cur.current;
    const g = goal.current;
    const v = camera.view;
    if (Math.abs(g.x - c.x) + Math.abs(g.y - c.y) < 0.5 && v?.enabled && v.offsetX === c.x && v.offsetY === c.y && v.fullWidth === size.width && v.fullHeight === size.height) return;
    c.x += (g.x - c.x) * k;
    c.y += (g.y - c.y) * k;
    if (Math.abs(g.x - c.x) + Math.abs(g.y - c.y) < 0.5) { c.x = g.x; c.y = g.y; }
    camera.setViewOffset(size.width, size.height, c.x, c.y, size.width, size.height);
    camera.updateProjectionMatrix();
    keepAlive(120);
  });

  // Selecting a node (click, keys, lists, search): center it in the free area and come close enough to
  // read it and its neighbours, never farther than the user already zoomed in. The angle is kept.
  const prevSelected = useRef<string>(undefined);
  useEffect(() => {
    const ctl = controls.current;
    const wasOpen = prevSelected.current !== undefined;
    prevSelected.current = selected;
    if (!selected || !ctl) return;
    const t = setTimeout(() => {
      const layerId = selected.slice(0, selected.indexOf('.'));
      const index = layerIds.indexOf(layerId);
      const group = layerGroups.get(layerId);
      const box = layout.layers[index]?.nodes[selected];
      if (!group?.visible || !box) return;
      const r = freeRect(size.width, size.height);
      const rest = restOf(index);
      world.set(rest.x + box.x, rest.y + 0.2, rest.z + box.z);
      // Where the camera is going, not where it is mid-flight (a layer focus may have just started).
      ctl.getTarget(target, true);
      const offset = ctl.getPosition(position, true).sub(target);
      // World units per screen pixel at distance D is 2·D·tan(fov/2) / height: fit about four node
      // widths across the free area and four depths down it.
      const tan = Math.tan((camera.fov / 2) * (Math.PI / 180));
      const near = (Math.max((box.w * 4) / (r.w * 0.9), (box.d * 4) / (r.h * 0.9)) * size.height) / (2 * tan);
      offset.setLength(Math.min(offset.length(), near));
      ctl.setLookAt(world.x + offset.x, world.y + offset.y, world.z + offset.z, world.x, world.y, world.z, true);
      keepAlive(1200);
    }, wasOpen ? 30 : 350); // the first selection waits for the inspector to open and the projection to settle
    return () => clearTimeout(t);
  }, [selected]);
}
