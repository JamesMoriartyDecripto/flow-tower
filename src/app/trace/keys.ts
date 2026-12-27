import type { Space } from './store';

const SPACE_BY_CODE = new Map<string, Space>([
  ['Digit1', 'tower'],
  ['Digit2', 'trace'],
  ['Digit3', 'analysis'],
]);

/** The workspace for Shift+1, Shift+2 or Shift+3 (read from the physical key, so any layout works). */
export function spaceKey(event: Pick<KeyboardEvent, 'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>): Space | undefined {
  if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return undefined;
  return SPACE_BY_CODE.get(event.code);
}
