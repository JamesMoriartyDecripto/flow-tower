import { useEffect, useMemo, useRef } from 'react';
import { CameraControls } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useShallow } from 'zustand/react/shallow';
import { Color, InstancedMesh, MeshStandardMaterial, Vector3, type BufferGeometry, type PerspectiveCamera } from 'three';
import { BatchLine } from '../scene/BatchLine';
import { commit, GLYPHS, setInstance, toSegments, UNIT_BOX } from '../scene/batch';
import { TextBatch, type TextItem } from '../scene/TextBatch';
import { FONTS } from '../theme';
import { distanceFor, framingOf } from './framing';
import { useHover } from './hover';
import { clipIds, useTrace } from './store';
import type { TraceJob } from '../../core/trace';
import { useTraceFrame } from './useTraceFrame';
import { colourAt, passedCount, towerModel, type TowerInstance, type TowerModel } from './towerModel';

const MATERIAL = new MeshStandardMaterial({ roughness: 0.6 });
const PLATE_MATERIAL = new MeshStandardMaterial({ roughness: 0.6, transparent: true, opacity: 0.85 });
const DRAG_LIMIT = 4;

function resolveColour(value: string, cache: Map<string, Color>): Color {
  let colour = cache.get(value);
  if (!colour) {
    const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
    colour = new Color(name ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : value);
    cache.set(value, colour);
  }
  return colour;
}

function isClick(event: ThreeEvent<MouseEvent>): boolean {
  return event.delta <= DRAG_LIMIT;
}

function useHand() {
  const gl = useThree((s) => s.gl);
  return {
    onPointerOver: () => { gl.domElement.style.cursor = 'pointer'; },
    onPointerOut: () => { gl.domElement.style.cursor = ''; },
  };
}

function stepBack() {
  const { event, phase } = useTrace.getState();
  if (event) useTrace.setState({ event: undefined });
  else if (phase !== undefined) useTrace.setState({ phase: undefined });
}

function Marks({ geometry, items, scale, passed }: { geometry: BufferGeometry; items: TowerInstance[]; scale: [number, number, number]; passed: number }) {
  const openEvent = useTrace((s) => s.openEvent);
  const invalidate = useThree((s) => s.invalidate);
  const hand = useHand();
  const clearHover = () => useHover.setState({ id: undefined });
  const mesh = useMemo(() => {
    const out = new InstancedMesh(geometry, MATERIAL, items.length);
    items.forEach((item, i) => setInstance(out, i, [item.x, item.y, item.z], scale));
    commit(out);
    return out;
  }, [geometry, items, scale]);
  const colours = useMemo(() => new Map<string, Color>(), [mesh]);
  useEffect(() => () => mesh.dispose(), [mesh]);
  useEffect(() => {
    items.forEach((item, i) => mesh.setColorAt(i, resolveColour(colourAt(item, passed), colours)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    invalidate();
  }, [mesh, items, passed, colours, invalidate]);
  return (
    <primitive
      object={mesh}
      {...hand}
      onPointerMove={(hit: ThreeEvent<PointerEvent>) => {
        const id = hit.instanceId === undefined ? undefined : items[hit.instanceId]?.events[0];
        if (hit.buttons || id === undefined) clearHover();
        else useHover.setState({ id, x: hit.clientX, y: hit.clientY });
      }}
      onPointerOut={() => {
        hand.onPointerOut();
        clearHover();
      }}
      onPointerDown={clearHover}
      onClick={(hit: ThreeEvent<MouseEvent>) => {
        const id = hit.instanceId === undefined ? undefined : items[hit.instanceId]?.events[0];
        if (!isClick(hit) || id === undefined) return;
        hit.stopPropagation();
        openEvent(id);
      }}
    />
  );
}

function Plates({ model }: { model: TowerModel }) {
  const showPhase = useTrace((s) => s.showPhase);
  const hand = useHand();
  const mesh = useMemo(() => {
    const out = new InstancedMesh(UNIT_BOX, PLATE_MATERIAL, model.floors.length);
    const colour = resolveColour('var(--plate)', new Map());
    model.floors.forEach((f, i) => {
      setInstance(out, i, [0, f.y - 0.03, 0], [f.width, 0.02, f.depth]);
      out.setColorAt(i, colour);
    });
    commit(out);
    return out;
  }, [model]);
  useEffect(() => () => mesh.dispose(), [mesh]);
  return (
    <primitive
      object={mesh}
      {...hand}
      onClick={(hit: ThreeEvent<MouseEvent>) => {
        if (!isClick(hit) || hit.instanceId === undefined) return;
        hit.stopPropagation();
        showPhase(model.floors[hit.instanceId].index, false);
      }}
    />
  );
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
  const titles = useMemo<TextItem[]>(() => {
    const white = resolveColour('var(--white)', new Map());
    const floorTitles = model.floors.map((f): TextItem => ({
      text: f.title.toUpperCase(),
      position: [-f.width / 2, f.y + 0.4, f.depth / 2 + 0.5],
      fontSize: 0.9,
      color: white,
      opacity: 1,
      anchorX: 'left',
      flat: false,
    }));
    const names = model.names.map((n): TextItem => ({
      text: n.text,
      position: [n.x, n.y, n.z],
      fontSize: 0.32,
      color: white,
      opacity: 1,
      anchorX: 'center',
      flat: false,
    }));
    return [...floorTitles, ...names];
  }, [model]);
  return (
    <>
      <BatchLine points={lines.points} vertexColors={lines.colors} />
      <TextBatch items={titles} font={FONTS.ui} />
    </>
  );
}

/** The layout the camera frames: the open phase and event only, so the playhead, the pick and the search do not aim it. */
function layoutOf(job: TraceJob, phase: number | undefined, event: string | undefined): TowerModel {
  return towerModel(job, { picked: new Set(), query: '', phase, event });
}

const HEX_SCALE: [number, number, number] = [1, 1, 1];
const SCRIPT_SCALE: [number, number, number] = [0.4, 0.4, 0.4];
const PERSON_SCALE: [number, number, number] = [1.2, 1.2, 1.2];
const CELL_SCALE: [number, number, number] = [0.2, 0.1, 0.2];

/** The job's phases as a tower of floors in the trace space: marks and cells are instanced, the frame is one batch. */
export function TimeTower() {
  const job = useTrace((s) => s.job);
  const head = useTrace((s) => s.head);
  const picked = useTrace((s) => s.picked);
  const query = useTrace((s) => s.query);
  const event = useTrace((s) => s.event);
  const phase = useTrace((s) => s.phase);
  const clip = useTrace(useShallow((s) => (s.head !== undefined ? clipIds(s) : [])));
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const passed = useMemo(() => (job ? passedCount(job, head ?? 1) : 0), [job, head]);
  const model = useMemo(
    () => (job ? towerModel(job, { picked, query, phase, event, clip }) : undefined),
    [job, picked, query, phase, event, clip],
  );
  useEffect(() => { invalidate(); }, [model, invalidate]);
  const controls = useRef<CameraControls>(null);
  const free = useTraceFrame();
  useEffect(() => {
    const c = controls.current;
    if (!job || !c) return;
    const f = framingOf(layoutOf(job, phase, event), phase, event);
    const distance = distanceFor(f, camera.fov, free, size);
    const [dx, dy, dz] = f.direction;
    const [tx, ty, tz] = f.target;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    c.setLookAt(tx + dx * distance, ty + dy * distance, tz + dz * distance, tx, ty, tz, smooth);
    invalidate();
  }, [job, phase, event, free, size, camera, invalidate]);
  if (!model) return null;
  return (
    <>
      <CameraControls ref={controls} makeDefault minDistance={4} maxDistance={400} dollySpeed={0.6} smoothTime={0.35} />
      <ambientLight intensity={0.8} />
      <directionalLight position={[20, 40, 30]} intensity={1.2} />
      <mesh
        position={[0, (model.floors.at(-1)?.y ?? 0) - 1, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(hit: ThreeEvent<MouseEvent>) => { if (isClick(hit)) stepBack(); }}
      >
        <planeGeometry args={[2000, 2000]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <Plates model={model} />
      <Marks geometry={GLYPHS.hex} items={model.markers.model} scale={HEX_SCALE} passed={passed} />
      <Marks geometry={UNIT_BOX} items={model.markers.script} scale={SCRIPT_SCALE} passed={passed} />
      <Marks geometry={GLYPHS.sphere} items={model.markers.person} scale={PERSON_SCALE} passed={passed} />
      <Marks geometry={UNIT_BOX} items={model.cells} scale={CELL_SCALE} passed={passed} />
      <Structure model={model} />
    </>
  );
}
