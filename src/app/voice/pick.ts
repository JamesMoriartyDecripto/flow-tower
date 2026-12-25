import { norm } from './commands';

const PICK: Record<string, number> = {
  primo: 0, prima: 0, uno: 0, first: 0, one: 0, secondo: 1, seconda: 1, due: 1, second: 1, two: 1,
  terzo: 2, terza: 2, tre: 2, third: 2, three: 2, quarto: 3, quarta: 3, quattro: 3, fourth: 3, four: 3,
};
const FILLER = new Set(['il', 'la', 'l', 'lo', 'the', 'quello', 'quella', 'that', 'number', 'numero']);

/** "il secondo", "two", "3": a short answer that is only a pick. "livello tre" is a command, not a pick. */
export function pickOf(text: string): number | undefined {
  const words = norm(text).split(' ').filter((w) => w && !FILLER.has(w));
  if (words.length !== 1) return undefined;
  return PICK[words[0]] ?? (/^[1-4]$/.test(words[0]) ? Number(words[0]) - 1 : undefined);
}
