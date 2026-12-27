import { useRef } from 'react';
import { usePrefs } from '../settings';
import { STATIC } from '../staticData';
import { useDialogFocus } from './dialog';

/** Exported so a test can hold the rule: every HUD feature is listed here, with no clashing key. */
export const GROUPS: [string, [string, string][]][] = [
  ['Navigate', [
    ['← → ↑ ↓', 'Move to the nearest node; ↑ ↓ cross to the layer above / below'],
    ['PgUp PgDn', 'Previous / next layer'],
    ['1 – 9', 'Focus a layer'],
    ['0', 'Overview of the whole tower'],
    ['Enter', 'Select the first node of the layer · open the node panel · enter a sub-tower'],
    ['C  Shift+C', 'Jump to the next / previous connected node (any layer)'],
    ['B', 'Back to the node you jumped from'],
    ['Esc', 'Back: file → node → layer → parent tower'],
    ['S  Shift+S', 'Next / previous node with a sub-tower · Enter dives in'],
    ['Backspace', 'Up to the parent tower, back on the node you entered from'],
    ['Shift+Backspace', 'Up to the project root'],
    ['Shift+1 – 3', 'Tower, Trace, Analysis (when a job is recorded)'],
  ]],
  ['Camera', [
    ['Shift + arrows', 'Orbit'],
    ['Alt + arrows', 'Pan'],
    ['+  −', 'Zoom in / out'],
    ['M', 'Tower ⇄ Map view (kept for sub-towers)'],
    ['O', 'Auto-orbit on / off'],
    ['P', 'Download the 3D view as PNG'],
    ['X', 'Download the focused layer (or all layers) as SVG'],
    ['D', 'Documentation as PDF: images, overview or full'],
    ['W  V', 'File viewer: wrap long lines · Markdown formatted / source'],
  ]],
  ['Panels', [
    ['/', 'Search nodes, models, tools'],
    ['I', 'Into the node panel: ↑ ↓ sections and buttons, ← → tabs, Enter press, Esc back to the scene'],
    ['[  ]', 'Previous / next tab of the selected node'],
    ['F', 'Live feed'],
    ['H', 'Hub panel (Now, Machines)'],
    ['V', 'Voice commands on / off: "open dev squad", "layer 2", "triage node", "map view", "back" (Italian too)'],
    ['L', 'Library (arrows move, Enter opens, T / M open as tower / map)'],
    [',', 'Settings · Tab through sections to Sharing (or click the SAT chip): pause, send a test'],
    ['?', 'This help'],
    ['Tab', 'Move between HUD buttons · Enter / Space press them'],
    ['↑ ↓  Home End', 'Inside any panel (layers, feed, files): walk its items'],
  ]],
  ['Trace and Analysis', [
    ['← →', 'Previous / next event'],
    ['↑ ↓', 'Previous / next phase (up from the first: the whole job)'],
    ['Space', 'Replay or pause'],
    ['Home', 'The whole job, without filters'],
    ['Z', 'Shrink both frames to icons, or restore them'],
    ['N', 'Next problem'],
    ['I  O', 'Range starts / ends at the open event'],
    ['F', 'Only the open phase'],
    ['/', 'Search events'],
    ['Esc', 'Back: event → phase → filters'],
  ]],
];

/** Keyboard reference (press ?). */
export function Shortcuts() {
  const help = usePrefs((s) => s.help);
  const panel = useRef<HTMLDivElement>(null);
  // Focus on the scroller inside the panel: keys scroll the element that has the focus, and the panel
  // itself does not scroll (its corners sit on it).
  useDialogFocus(panel, help, '.panel-scroll');
  if (!help) return null;
  const close = () => usePrefs.getState().set({ help: false });
  return (
    <div className="overlay" onClick={close}>
      <div className="panel shortcuts" ref={panel} role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="panel-scroll" tabIndex={-1}>
          <header>
            <div className="title">Keyboard</div>
            <button className="close" onClick={close} title="Close (Esc or ?)">✕</button>
          </header>
          <div className="keys">
            {/* Voice and the Hub panel need a server: the static demo lists neither. */}
            {GROUPS.map(([title, all]) => [title, all.filter(([k]) => !STATIC || (k !== 'V' && k !== 'H'))] as const).map(([title, keys]) => (
              <section key={title}>
                <h3>{title}</h3>
                <dl>
                  {keys.map(([k, what]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}
                </dl>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
