// Tells which step of each decision card a repo is on, from file paths and contents only.
import { PLATFORM_SIGNALS } from './platform-signals.mjs';
import { isTestPath } from './ecosystems.mjs';

const SKIP = new Set(['node_modules', '.git', 'vendor', 'dist', 'build']);
const MAX_CHARS = 256 * 1024;
const PER_STEP = 5;

// files: [{ path, read(): string | null }]; inventory's walk already leaves out symlinks.
export function detectPlatform(files) {
  const hits = new Map();
  for (const f of files) {
    if (f.path.split('/').some((s) => SKIP.has(s))) continue;
    let text; // read at most once, and only when a text signal applies
    for (const s of PLATFORM_SIGNALS) {
      if (s.path && !s.path.test(f.path)) continue;
      if (s.inPath && !s.inPath.test(f.path)) continue;
      let line = null;
      if (s.text) {
        if (isTestPath(f.path)) continue; // a test dependency says nothing about the platform
        if (text === undefined) {
          const t = f.read();
          text = t !== null && t.length <= MAX_CHARS ? t : null;
        }
        const m = text === null ? null : s.text.exec(text);
        if (!m) continue;
        line = text.slice(0, m.index).split('\n').length;
      }
      const key = `${s.card}\0${s.step}`;
      const list = hits.get(key) ?? [];
      if (!list.some((h) => h.path === f.path)) list.push({ card: s.card, step: s.step, path: f.path, line });
      hits.set(key, list);
    }
  }
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  return [...hits.values()]
    .flatMap((l) => l.sort((a, b) => cmp(a.path, b.path)).slice(0, PER_STEP))
    .sort((a, b) => cmp(a.card, b.card) || cmp(a.step, b.step) || cmp(a.path, b.path));
}
