import { describe, expect, it } from 'vitest';
import { toAction, tourLanguage } from '../src/app/voice/decide';
import type { ResolvedTower } from '../src/core/types';

/** The language a tour started by the decision model is narrated in (#518). */
describe('decision model tour language (#518)', () => {
  it('tells an Italian tour request from an English one', () => {
    expect(tourLanguage('Portami in giro per la torre, raccontandomela.')).toBe('it');
    expect(tourLanguage('Facciamo una visita')).toBe('it');
    expect(tourLanguage('Take me around the tower')).toBe('en');
    expect(tourLanguage('Show me around, please')).toBe('en');
  });

  it('starts a guided tour in the language the user spoke', () => {
    const tower = {} as ResolvedTower;
    const said = 'Portami in giro per la torre, raccontandomela.';
    expect(toAction({ action: 'guided_tour', p: 1 } as never, said, tower)).toEqual({ kind: 'tour', op: 'start', said, lang: 'it', overview: true });
  });
});
