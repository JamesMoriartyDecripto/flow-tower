import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { keepAlive } from '../scene/frameBudget';
import { freeRect, type FreeRect } from '../scene/hudFrame';
import { MIN_FREE } from './framing';

const PANELS = '.trace-detail, .trace-time, .trace-feed';

type Probe = { matches(selector: string): boolean; querySelector(selector: string): unknown };

function isProbe(n: Node | Probe): n is Probe {
  return 'matches' in n;
}

/** Whether any node is a panel or holds one. Text nodes have neither method and never match. */
export function touchesPanels(nodes: Iterable<Node | Probe>, selector: string): boolean {
  for (const n of nodes) {
    if (isProbe(n) && (n.matches(selector) || n.querySelector(selector))) return true;
  }
  return false;
}

function sameRect(a: FreeRect, b: FreeRect): boolean {
  return a.left === b.left && a.top === b.top && a.w === b.w && a.h === b.h;
}

/**
 * The trace space's view: the projection centre moves, smoothly, to the middle of the free area between
 * its panels (setViewOffset, as useHudFrame does). Returns that free area, so the framing fits it.
 */
export function useTraceFrame(): FreeRect {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const [free, setFree] = useState<FreeRect>(() => freeRect(size.width, size.height, MIN_FREE));
  const goal = useRef({ x: 0, y: 0 });
  const cur = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const measure = () => setFree((prev) => {
      const next = freeRect(size.width, size.height, MIN_FREE);
      return sameRect(prev, next) ? prev : next;
    });
    const resizes = new ResizeObserver(measure);
    const observePanels = () => document.querySelectorAll(PANELS).forEach((el) => resizes.observe(el));
    let hudChanges: MutationObserver | undefined;
    let frame = 0;
    const attach = () => {
      const hud = document.querySelector('.hud');
      if (!hud) {
        frame = requestAnimationFrame(attach);
        return;
      }
      observePanels();
      measure();
      hudChanges = new MutationObserver((records) => {
        const touched = records.some((r) => touchesPanels([...r.addedNodes, ...r.removedNodes], PANELS));
        if (!touched) return;
        observePanels();
        measure();
      });
      hudChanges.observe(hud, { childList: true, subtree: true });
    };
    attach();
    return () => {
      cancelAnimationFrame(frame);
      resizes.disconnect();
      hudChanges?.disconnect();
    };
  }, [size.width, size.height]);

  useEffect(() => {
    goal.current = { x: size.width / 2 - (free.left + free.w / 2), y: size.height / 2 - (free.top + free.h / 2) };
    keepAlive(600);
    invalidate();
  }, [free, size.width, size.height, invalidate]);

  useEffect(() => () => {
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }, [camera]);

  useFrame((_, dt) => {
    const g = goal.current;
    const c = cur.current;
    if (c.x === g.x && c.y === g.y) return;
    const k = 1 - Math.exp(-dt * 8);
    c.x += (g.x - c.x) * k;
    c.y += (g.y - c.y) * k;
    if (Math.abs(g.x - c.x) + Math.abs(g.y - c.y) < 0.5) { c.x = g.x; c.y = g.y; }
    camera.setViewOffset(size.width, size.height, c.x, c.y, size.width, size.height);
    camera.updateProjectionMatrix();
    keepAlive(120);
  });

  return free;
}
