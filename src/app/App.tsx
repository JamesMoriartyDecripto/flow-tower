import { lazy, Suspense, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useWorkspaceSync } from './api';
import { Controls, Issues, LayerNav, Legend, TopBar } from './hud/Chrome';
import { PhoneTabs, type PhoneSheet } from './hud/PhoneTabs';
import { FileViewer } from './hud/FileViewer';
import { HubPanel, useHub } from './hud/Hub';
import { Inspector } from './hud/Inspector';
import { Library } from './hud/Library';
import { LiveFeed } from './hud/LiveFeed';
import { LiveChips } from './hud/LiveChips';
import { Settings } from './hud/Settings';
import { Shortcuts } from './hud/Shortcuts';
import { PdfMenu, usePdfMenu } from './hud/PdfMenu';
import { cycleConnection, jumpBack } from './hud/Connections';
import { focusInspector, panelKey, panelOf } from './hud/focusNav';
import { Tooltip } from './hud/Tooltip';
import { NodeList } from './hud/NodeList';
import { TowerInfo } from './hud/TowerInfo';
import { VoiceCaption } from './hud/Voice';
import { useVoice } from './voice/voice';
import { converse } from './voice/agent';
import { CHROME, STATIC } from './staticData';
import { chooseView, usePrefs, viewFor } from './settings';
import { useLive, useLiveSync } from './live';
import { useDemoSimulator } from './demo';
import { exportPng, exportSvg } from './exporter';
import { Snapshot } from './scene/Snapshot';
import { navigate, nextSubTower, nudgeCamera, stepLayer, type Dir } from './keynav';
import { Effects } from './scene/Effects';
import { TowerScene } from './scene/Tower';
import { FrameDriver } from './scene/frameBudget';
import { findNode, useStore, useTower } from './store';
import { CAMERA_START } from './theme';
import { runTraceAction, spaceKey, traceKey } from './trace/keys';
import { useTrace } from './trace/store';
import { scopeOf } from './trace/scope';
import { TimeTower } from './trace/TimeTower';
import { useTimelineDrop } from './trace/Share';

const TraceSpace = lazy(() => import('./trace/TraceSpace'));

export function App() {
  useWorkspaceSync();
  useLiveSync();
  useDemoSimulator();
  useKeyboard();
  useTimelineDrop();
  const tower = useTower();
  const error = useStore((s) => s.error);
  const selected = useStore((s) => s.selected);
  const quality = useStore((s) => s.quality);
  const space = useTrace((s) => s.space);
  const inTower = space === 'tower';
  const themeRev = usePrefs((s) => s.themeRev);
  const hints = usePrefs((s) => s.hints);
  const hubOpen = useHub((s) => s.open);
  const feedOpen = useLive((s) => s.feedOpen);
  useDefaultView();
  useTowerOnOpen();
  useTraceScope();
  const [showIssues, setShowIssues] = useState(false);
  const [sheet, setSheet] = useState<PhoneSheet>();
  const broken = tower && tower.layers.length === 0;

  return (
    <>
      <Canvas
        dpr={quality === 'high' ? [1, 2] : 1}
        camera={{ fov: 42, near: 0.1, far: 2000, position: CAMERA_START }}
        gl={{ antialias: quality === 'eco', powerPreference: 'high-performance' }}
        frameloop="demand"
        onPointerMissed={() => useStore.getState().select(undefined)}
        onCreated={(state) => { if (import.meta.env.DEV) Object.assign(window, { __flowTower: { store: useStore, three: state, voice: (text: string) => useVoice.getState().run(text), ask: (text: string) => converse(text), hear: (text: string) => useVoice.getState().hear(text) } }); }}
      >
        <Suspense fallback={null}>
          {inTower && <TowerScene key={themeRev} />}
          {space === 'trace' && <TimeTower />}
          <FrameDriver />
          <Effects />
          <Snapshot />
        </Suspense>
      </Canvas>
      <div className="scanlines" />
      {inTower && <LiveChips />}
      <div className="hud" data-sheet={sheet ?? ''}>
        {CHROME && <TopBar onIssues={() => setShowIssues((v) => !v)} />}
        {!inTower && <Suspense fallback={null}><TraceSpace /></Suspense>}
        {inTower && CHROME && (
          <div className="left-column">
            <LayerNav />
            <Legend />
          </div>
        )}
        {inTower && CHROME && <Controls />}
        {inTower && <PhoneTabs sheet={sheet} onSheet={setSheet} />}
        {inTower && CHROME && !selected && hints && !feedOpen && (
          <div className="hint">DRAG rotate · SHIFT+DRAG pan · SCROLL zoom · CLICK inspect · DBL-CLICK enter · ARROWS move · M map · ESC back · ? all keys</div>
        )}
        <HubPanel />
        {/* The Hub panel takes the Inspector's place: the node panel and the layer list would fight it for the right edge. */}
        {inTower && !hubOpen && <Inspector />}
        {inTower && !hubOpen && <NodeList />}
        {/* Issues takes the same top-right place as the card, so the card waits until Issues is closed. */}
        {inTower && CHROME && !hubOpen && !(showIssues || broken) && <TowerInfo />}
        <LiveFeed />
        {inTower && (showIssues || broken) && <Issues onClose={() => setShowIssues(false)} />}
      </div>
      <FileViewer />
      <Settings />
      <Shortcuts />
      <PdfMenu />
      <Tooltip />
      {CHROME && <Library />}
      <VoiceCaption />
      {!tower && (
        <div className="boot">
          <div>
            <div className="title">{error ? 'Link failure' : 'Initializing tower'}</div>
            <p>{error ?? 'Resolving agents, prompts and flows…'}</p>
          </div>
        </div>
      )}
    </>
  );
}

/** Applies the default view (tower / map / auto by complexity) whenever another tower comes on screen. */
function useDefaultView() {
  const tower = useTower();
  useEffect(() => {
    if (!tower) return;
    const view = viewFor(usePrefs.getState().defaultView, tower.layers.length);
    if (new URLSearchParams(location.search).has('view')) return;
    useStore.getState().set({ view });
  }, [tower?.id]);
}

/** The trace scope follows the open tower: its breadcrumb, its project folder, and the library's towers. */
function useTraceScope() {
  const stack = useStore((s) => s.stack);
  const workspace = useStore((s) => s.workspace);
  const repos = useTrace((s) => s.repos);
  useEffect(() => {
    if (!workspace) return;
    useTrace.getState().setScope(scopeOf(workspace, stack, repos));
  }, [workspace, stack, repos]);
}

/** Opening a project from the library (or any tower change in the stack) returns to the tower space. */
function useTowerOnOpen() {
  const stackKey = useStore((s) => s.stack.join('/'));
  useEffect(() => {
    void useTrace.getState().goTo('tower');
  }, [stackKey]);
}

const ARROWS: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

/** Library: arrows move between cards from anywhere, T / M open the focused card as tower / map. */
function libraryKey(e: KeyboardEvent) {
  const cards = [...document.querySelectorAll<HTMLElement>('[data-card]')];
  const active = document.activeElement as HTMLElement | null;
  // Focus may be on any control inside a card (title, description, Tower / Map).
  const i = active ? cards.findIndex((c) => c.contains(active)) : -1;
  const focusCard = (c?: HTMLElement) => c?.querySelector<HTMLElement>('.lib-main')?.focus();
  // A focused description scrolls with ↑ ↓; ← → still move between cards.
  if (active?.matches('.lib-desc') && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return;
  if (e.key in ARROWS) {
    e.preventDefault();
    if (i < 0) return focusCard(document.querySelector<HTMLElement>('.lib-card.current') ?? cards[0]);
    const cols = cards.filter((c) => c.offsetTop === cards[0].offsetTop).length || 1;
    const step = { left: -1, right: 1, up: -cols, down: cols }[ARROWS[e.key]];
    // ← → wrap around the ends; ↑ ↓ stop at the first / last row.
    const next = Math.abs(step) === 1 ? (i + step + cards.length) % cards.length : Math.min(cards.length - 1, Math.max(0, i + step));
    focusCard(cards[next]);
  } else if (e.key === '/') {
    e.preventDefault();
    document.querySelector<HTMLInputElement>('.lib-head input')?.focus();
  } else if (i >= 0 && (e.key === 't' || e.key === 'm')) {
    cards[i].querySelectorAll<HTMLElement>('.lib-open .btn')[e.key === 't' ? 0 : 1]?.click();
  }
}

/** The whole app from the keyboard: see the ? overlay (hud/Shortcuts.tsx) for the full map. */
function useKeyboard() {
  const tower = useTower();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // Typing in a text field must not trigger shortcuts; sliders keep their arrows.
      if (t instanceof HTMLInputElement && (t.type !== 'range' || e.key in ARROWS)) return;
      // A focused HUD button keeps Enter / Space for itself.
      if ((e.key === 'Enter' || e.key === ' ') && t.closest('button, [role="button"], a')) return;
      if (e.metaKey || e.ctrlKey) return;
      if (e.key === 'Escape' && useVoice.getState().hush()) return; // a reply is playing: Esc silences it first
      const s = useStore.getState();
      const prefs = usePrefs.getState();
      if (e.key === '?') { prefs.set({ help: !prefs.help }); return; }
      if (prefs.help) { if (e.key === 'Escape') prefs.set({ help: false }); return; }
      if (prefs.open) { if (e.key === 'Escape') prefs.set({ open: false }); return; }
      // The PDF menu is modal too: Esc closes it, other keys wait until it is closed.
      if (usePdfMenu.getState().open) { if (e.key === 'Escape') usePdfMenu.getState().show(false); return; }
      // The Hub panel has no modal: it takes Esc before the usual chain (file → node → layer → tower).
      if (e.key === 'Escape' && useHub.getState().open) { useHub.getState().close(); return; }
      if (e.key === ',') { e.preventDefault(); prefs.set({ open: true }); return; }
      if (s.library) {
        if (e.key === 'Escape' && s.stack.length) s.showLibrary(false);
        else if ((e.key === 'v' || e.key === 'V') && !e.repeat && !STATIC) useVoice.getState().toggle(); // held V must not flip the mic on and off
        // H opens the Hub panel from the library too. The filter box never gets here (it returns above while
        // focused), so an H typed there still types. The library covers the panel, so it closes first.
        else if (e.key.toLowerCase() === 'h' && !e.altKey && !STATIC) {
          e.preventDefault();
          if (s.stack.length) s.showLibrary(false);
          useHub.getState().toggle();
        }
        else libraryKey(e);
        return;
      }
      const trace = useTrace.getState();
      if (!STATIC && (trace.jobs.length || trace.job)) {
        const space = spaceKey(e);
        if (space) { e.preventDefault(); void trace.goTo(space); return; }
      }
      // Focus inside a HUD panel: arrows walk the panel, Esc returns to the scene.
      const panel = panelOf(t);
      if (panel) {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (s.file) s.openFile(undefined);
          else t.blur();
          return;
        }
        if (panelKey(panel, e)) { e.preventDefault(); return; }
        if (e.key === 'PageUp' || e.key === 'PageDown') return; // native scrolling of the panel
      }
      // The tower's keys wait for the tower space; L, V and H work everywhere.
      if (trace.space !== 'tower') {
        const action = traceKey(e);
        if (action && !t.matches('input, textarea, select, [contenteditable]')) {
          e.preventDefault();
          runTraceAction(action);
          return;
        }
        const lower = e.key.toLowerCase();
        if (lower === 'l') { e.preventDefault(); s.showLibrary(true); }
        else if (lower === 'v' && !e.repeat && !STATIC) useVoice.getState().toggle();
        else if (lower === 'h' && !e.altKey && !STATIC) useHub.getState().toggle();
        return;
      }
      const dir = ARROWS[e.key];
      if (dir && tower) {
        e.preventDefault();
        if (e.shiftKey) nudgeCamera('orbit', dir === 'left' ? -1 : dir === 'right' ? 1 : 0, dir === 'up' ? -1 : dir === 'down' ? 1 : 0);
        else if (e.altKey) nudgeCamera('pan', dir === 'left' ? -1 : dir === 'right' ? 1 : 0, dir === 'up' ? 1 : dir === 'down' ? -1 : 0);
        else navigate(tower, dir);
        return;
      }
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === 'l') {
        e.preventDefault(); // the library focuses its filter: do not type the "l" into it
        s.showLibrary(true);
      } else if (key === 'Escape') {
        if (s.file) s.openFile(undefined);
        else if (s.selected) s.select(undefined);
        else if (s.focusedLayer !== undefined) s.resetView();
        else if (s.stack.length > 1) s.goTo(s.stack.length - 2);
      } else if (key === 'Backspace' && s.stack.length > 1) {
        s.goTo(e.shiftKey ? 0 : s.stack.length - 2);
      } else if (key === 's' && tower) {
        nextSubTower(tower, e.shiftKey ? -1 : 1);
      } else if (key === 'PageUp' || key === 'PageDown') {
        e.preventDefault();
        if (tower) stepLayer(tower, key === 'PageDown' ? 1 : -1);
      } else if (key === 'm') {
        chooseView(s.view === 'map' ? 'tower' : 'map');
      } else if (key === 'o') {
        s.set({ autoRotate: !s.autoRotate });
      } else if (key === 'v' && !e.repeat && !STATIC) {
        useVoice.getState().toggle();
      } else if (key === 'f') {
        useLive.getState().toggleFeed();
      } else if (key === 'h' && !e.altKey && !STATIC) {
        useHub.getState().toggle();
      } else if (key === '+' || key === '=') {
        nudgeCamera('zoom', 1);
      } else if (key === '-' || key === '_') {
        nudgeCamera('zoom', -1);
      } else if (key === '[' || key === ']') {
        window.dispatchEvent(new CustomEvent('flow-tower:tab', { detail: key === ']' ? 1 : -1 }));
      } else if (key === '0') {
        s.resetView();
      } else if (/^[1-9]$/.test(key) && tower && Number(key) <= tower.layers.length) {
        s.focusLayer(Number(key) - 1);
      } else if (key === 'Enter' && tower) {
        const node = findNode(tower, s.selected);
        if (node?.tower) s.enterTower(node.tower);
        else if (node) focusInspector();
        else navigate(tower, 'right');
      } else if (key === 'i' && s.selected) {
        focusInspector();
      } else if (key === 'c' && tower) {
        cycleConnection(tower, e.shiftKey ? -1 : 1);
      } else if (key === 'b' && tower) {
        jumpBack(tower);
      } else if (key === 'p' && tower) {
        void exportPng();
      } else if (key === 'x' && tower) {
        void exportSvg();
      } else if (key === 'd' && tower) {
        usePdfMenu.getState().show(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tower]);
}
