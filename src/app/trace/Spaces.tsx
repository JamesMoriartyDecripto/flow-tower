import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { STATIC } from '../staticData';
import { useTrace, type Space } from './store';

const SPACES: [Space, string][] = [
  ['tower', 'Tower'],
  ['trace', 'Trace'],
  ['analysis', 'Analysis'],
];

const REFRESH_MS = 10_000;

/** Tower, Trace and Analysis tabs: shown only once a job is recorded (never in the static demo). */
export function Spaces() {
  const { space, jobs, opened, job, goTo, refresh } = useTrace(
    useShallow((s) => ({ space: s.space, jobs: s.jobs, opened: s.opened, job: s.job, goTo: s.goTo, refresh: s.refresh })),
  );

  useEffect(() => {
    if (STATIC) return;
    let last = -Infinity;
    const load = () => {
      const now = Date.now();
      if (now - last < REFRESH_MS) return;
      last = now;
      void refresh();
    };
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [refresh]);

  if (!jobs.length && !opened.length && !job) return null;
  return (
    <nav className="seg" aria-label="Workspaces">
      {SPACES.map(([key, label]) => (
        <button key={key} className={space === key ? 'on' : ''} aria-current={space === key ? 'page' : undefined} onClick={() => void goTo(key)}>
          {label}
        </button>
      ))}
    </nav>
  );
}
