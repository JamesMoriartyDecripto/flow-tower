import type { Mark } from './view';

/** The colour of each mark, as a CSS variable of the stylesheet. */
export const TONE: Record<Mark, string> = {
  read: 'var(--live-run)',
  edit: 'var(--amber)',
  check: 'var(--live-done)',
  fail: 'var(--live-error)',
  high: 'var(--error)',
  medium: 'var(--warn)',
  low: 'var(--dim)',
  measure: 'var(--orange)',
};
