import { describe, expect, it } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import { toAction } from '../src/app/voice/decide';
import { parseCommand } from '../src/app/voice/commands';
import type { ResolvedTower } from '../src/core/types';

const { workspace: ws } = await loadLibrary(['examples/dev-squad']);
const tower = ws.towers[ws.projects[0]] as ResolvedTower;
const say = (text: string) => parseCommand(text, { ws, tower });

/** The general tour: the whole tower by layer, so the overview is shown with it. */
const GENERAL_IT = ['panoramica guidata', 'spiegami la torre', 'fammi una panoramica della torre'];
const GENERAL_EN = ['guided tour', 'explain the tower'];
/** The node by node tour: every node, so the overview is not shown. */
const EVERY_NODE_IT = ['spiegami la torre nodo per nodo', 'raccontami la torre nodo per nodo', 'spiegami questa torre nodo per nodo', 'spiegami tutta la torre nodo per nodo'];
const EVERY_NODE_EN = ['explain the tower node by node', 'walk me through the tower node by node', 'explain this tower node by node', 'explain the whole tower node by node'];

describe('voice tour scope (#518)', () => {
  it('starts the general tour with the overview, in Italian and English', () => {
    for (const phrase of [...GENERAL_IT, ...GENERAL_EN]) {
      expect(say(phrase), phrase).toMatchObject({ kind: 'tour', op: 'start', overview: true });
    }
  });

  it('starts the node by node tour without the overview, in Italian and English', () => {
    for (const phrase of EVERY_NODE_IT) {
      expect(say(phrase), phrase).toEqual({ kind: 'tour', op: 'start', said: phrase, lang: 'it' });
    }
    for (const phrase of EVERY_NODE_EN) {
      expect(say(phrase), phrase).toEqual({ kind: 'tour', op: 'start', said: phrase, lang: 'en' });
    }
  });

  describe('toAction', () => {
    it('gives guided_tour the overview', () => {
      expect(toAction({ action: 'guided_tour', target: 'none', p: 1 }, 'explain the tower', tower))
        .toEqual({ kind: 'tour', op: 'start', said: 'explain the tower', lang: 'en', overview: true });
    });

    it('gives tour_every_node the tour without the overview, in the language said', () => {
      expect(toAction({ action: 'tour_every_node', target: 'none', p: 1 }, 'spiegami la torre nodo per nodo', tower))
        .toEqual({ kind: 'tour', op: 'start', said: 'spiegami la torre nodo per nodo', lang: 'it' });
    });
  });
});
