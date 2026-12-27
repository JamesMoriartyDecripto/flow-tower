import { useEffect, useMemo, useRef, useState } from 'react';
import { CameraControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { Color, InstancedMesh, MeshStandardMaterial, Vector3, type BufferGeometry, type PerspectiveCamera } from 'three';
import { BatchLine } from '../scene/BatchLine';
import { commit, GLYPHS, setInstance, toSegments, UNIT_BOX } from '../scene/batch';
import { fitScale } from '../scene/hudFrame';
import { TextBatch, type TextItem } from '../scene/TextBatch';
import { FONTS } from '../theme';
import { framingOf } from './framing';
import { useTrace } from './store';
import { towerModel, type TowerInstance, type TowerModel } from './towerModel';

const MATERIAL = new MeshStandardMaterial({ roughness: 0.6 });

function resolveColour(value: string, cache: Map<string, Color>): Color {
  let colour = cache.get(value);
  if (!colour) {
    const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
    colour = new Color(name ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : value);
    cache.set(value, colour);
  }
  return colour;
}

function Marks({ geometry, items, scale }: { geometry: BufferGeometry; items: TowerInstance[]; scale: [number, number, number] }) {
  const mesh = useMemo(() => {
    const out = new InstancedMesh(geometry, MATERIAL, items.length);
    const cache = new Map<string, Color>();
    items.forEach((item, i) => {
      setInstance(out, i, [item.x, item.y, item.z], scale);
      out.setColorAt(i, resolveColour(item.colour, cache));
    });
    commit(out);
    return out;
  }, [geometry, items, scale]);
  useEffect(() => () => mesh.dispose(), [mesh]);
  return <primitive object={mesh} />;
}

function floorOutline(y: number, width: number, depth: number): Vector3[] {
  const x = width / 2;
  const z = depth / 2;
  return [[-x, -z], [x, -z], [x, z], [-x, z], [-x, -z]].map(([px, pz]) => new Vector3(px, y, pz));
}

function Structure({ model }: { model: TowerModel }) {
  const lines = useMemo(() => {
    const cache = new Map<string, Color>();
    const dim = resolveColour('var(--dim)', cache);
    const plates = model.floors.map((f) => ({ points: floorOutline(f.y, f.width, f.depth), color: dim }));
    const edges = model.lines.map((l) => ({ points: l.points.map(([x, y, z]) => new Vector3(x, y, z)), color: resolveColour(l.colour, cache) }));
    const path = { points: model.floors.map((f) => new Vector3(0, f.y, 0)), color: dim };
    return toSegments([...plates, ...edges, path]);
  }, [model]);
  const titles = useMemo<TextItem[]>(() => model.floors.map((f): TextItem => ({
    text: f.title.toUpperCase(),
    position: [-f.width / 2, f.y + 0.4, f.depth / 2 + 0.5],
    fontSize: 0.5,
    color: resolveColour('var(--white)', new Map()),
    opacity: 1,
    anchorX: 'left',
    flat: false,
  })), [model]);
  return (
    <>
      <BatchLine points={lines.points} vertexColors={lines.colors} />
      <TextBatch items={titles} font={FONTS.ui} />
    </>
  );
}

/** The job's phases as a tower of floors in the trace space: marks and cells are instanced, the frame is one batch. */
export function TimeTower() {
  const job = useTrace((s) => s.job);
  const metric = useTrace((s) => s.metric);
  const compress = useTrace((s) => s.compress);
  const head = useTrace((s) => s.head);
  const picked = useTrace((s) => s.picked);
  const query = useTrace((s) => s.query);
  const event = useTrace((s) => s.event);
  const phase = useTrace((s) => s.phase);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const model = useMemo(
    () => (job ? towerModel(job, { metric, compress, head, picked, query, event }) : undefined),
    [job, metric, compress, head, picked, query, event],
  );
  useEffect(() => { invalidate(); }, [model, invalidate]);
  const controls = useRef<CameraControls>(null);
  // A panel of the trace space that changes size changes the free area the framing fits: measure again.
  const [panelsNonce, setPanelsNonce] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(() => setPanelsNonce((n) => n + 1));
    document.querySelectorAll('.trace-detail, .trace-charts, .trace-time').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const c = controls.current;
    if (!model || !c) return;
    const f = framingOf(model, phase, event);
    const distance = (Math.max(f.width, f.height) / (2 * Math.tan((camera.fov / 2) * (Math.PI / 180)))) * fitScale(size.width, size.height);
    const [dx, dy, dz] = f.direction;
    const [tx, ty, tz] = f.target;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    c.setLookAt(tx + dx * distance, ty + dy * distance, tz + dz * distance, tx, ty, tz, smooth);
    invalidate();
  }, [model, phase, event, size.width, size.height, panelsNonce, camera, invalidate]);
  if (!model) return null;
  return (
    <>
      <CameraControls ref={controls} makeDefault minDistance={4} maxDistance={400} dollySpeed={0.6} smoothTime={0.35} />
      <ambientLight intensity={0.8} />
      <directionalLight position={[20, 40, 30]} intensity={1.2} />
      <Marks geometry={GLYPHS.hex} items={model.markers.model} scale={[1, 1, 1]} />
      <Marks geometry={UNIT_BOX} items={model.markers.script} scale={[0.4, 0.4, 0.4]} />
      <Marks geometry={GLYPHS.sphere} items={model.markers.person} scale={[1.2, 1.2, 1.2]} />
      <Marks geometry={UNIT_BOX} items={model.cells} scale={[0.2, 0.1, 0.2]} />
      <Structure model={model} />
    </>
  );
}
