import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { ResolvedTower, Workspace } from '../src/core/types';
import type { TourDeps } from '../src/app/voice/tour';
import { isFixed, norm, parseCommand, type VoiceAction } from '../src/app/voice/commands';

vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
const { execute, NOT_UNDERSTOOD } = await import('../src/app/voice/actions');
const { useStore } = await import('../src/app/store');

const { workspace: ws } = await loadLibrary(['examples/dev-squad', 'examples/db-api-playbook', 'examples/physics-notes']);
const squad = ws.towers['dev-squad/dev-squad.tower.yaml'];
const { workspace: books } = await loadLibrary(['examples/ebook-studio']);
const studio = Object.values(books.towers).find((t) => t.name === 'Ebook Studio')!;
const deps = { stop: () => undefined, tour: {} as TourDeps };

function reset(selected?: string) {
  useStore.setState({ workspace: ws, stack: [squad.id], owners: [], library: false, selected, focusedLayer: undefined, file: undefined });
}

describe('voice enter (#598)', () => {
  beforeEach(() => reset());

  it('asks for a node when none is named or selected', () => {
    expect(execute({ kind: 'enter' }, deps)).toBe('Select a node, or name it');
    expect(useStore.getState().stack).toEqual([squad.id]);
  });

  it('refuses a named key that is not in the tower', () => {
    expect(execute({ kind: 'enter', node: 'nowhere.nothing' }, deps)).toBe(NOT_UNDERSTOOD);
    expect(useStore.getState().stack).toEqual([squad.id]);
  });

  it('selects and focuses a named node with no sub-tower, and stays on the tower', () => {
    expect(execute({ kind: 'enter', node: 'intake.triage' }, deps)).toBe('Triage has no sub-tower');
    expect(useStore.getState().stack).toEqual([squad.id]);
    expect(useStore.getState().selected).toBe('intake.triage');
    expect(useStore.getState().focusedLayer).toBe(0);
  });

  it('enters the named sub-tower and records the node it was entered from', () => {
    reset('intake.triage');
    expect(execute({ kind: 'enter', node: 'specialists.coder' }, deps)).toBe('Runner loop');
    const { stack, owners, selected } = useStore.getState();
    expect(stack).toHaveLength(2);
    expect(stack[1]).toContain('runner-loop');
    expect(owners[1]).toBe('specialists.coder');
    expect(selected).toBeUndefined();
  });

  it('enters the selected sub-tower when no node is named', () => {
    reset('specialists.coder');
    expect(execute({ kind: 'enter' }, deps)).toBe('Runner loop');
    expect(useStore.getState().stack).toHaveLength(2);
    expect(useStore.getState().owners[1]).toBe('specialists.coder');
  });

  it('closes the library when it enters a sub-tower', () => {
    reset('specialists.coder');
    useStore.setState({ library: true });
    execute({ kind: 'enter' }, deps);
    expect(useStore.getState().library).toBe(false);
  });

  it('keeps the selected node with no sub-tower and does not enter anything', () => {
    reset('intake.triage');
    expect(execute({ kind: 'enter' }, deps)).toBe('Triage has no sub-tower');
    expect(useStore.getState().stack).toEqual([squad.id]);
    expect(useStore.getState().selected).toBe('intake.triage');
  });

  it('closes the library when the named node has no sub-tower', () => {
    reset();
    useStore.setState({ library: true });
    expect(execute({ kind: 'enter', node: 'intake.triage' }, deps)).toBe('Triage has no sub-tower');
    expect(useStore.getState().library).toBe(false);
    expect(useStore.getState().selected).toBe('intake.triage');
  });

  it('says the sub-tower did not load, selects the node and stays on the tower', () => {
    const coder = squad.layers.flatMap((l) => l.nodes).find((n) => n.key === 'specialists.coder')!;
    const towers = { ...ws.towers };
    delete towers[coder.tower!];
    reset();
    useStore.setState({ workspace: { ...ws, towers }, library: true });
    expect(execute({ kind: 'enter', node: 'specialists.coder' }, deps)).toBe('The sub-tower of Coder did not load');
    expect(useStore.getState().stack).toEqual([squad.id]);
    expect(useStore.getState().owners).toEqual([]);
    expect(useStore.getState().selected).toBe('specialists.coder');
    expect(useStore.getState().library).toBe(false);
  });
});

describe('voice enter phrases (#598)', () => {
  const at = (text: string) => parseCommand(text, { ws, tower: squad });
  const atBooks = (text: string) => parseCommand(text, { ws: books, tower: studio });

  it('enters the selected node for every sub-tower phrase, in both languages', () => {
    for (const text of [
      'entra', 'entra nella sottotorre', 'entra nella sottotorre di questo nodo', 'entra nella sua sottotorre',
      'entra in questo nodo', 'apri la sottotorre di questo nodo', 'enter the sub-tower', 'enter this node',
      'enter the sub-tower of this node', 'open its sub-tower', 'puoi entrare nella sottotorre', 'can you dive in',
    ]) expect(at(text), text).toEqual({ kind: 'enter' });
  });

  it('names the coder node of dev-squad when the phrase names it', () => {
    const coder = { kind: 'enter', node: 'specialists.coder' };
    for (const text of [
      'entra nella sottotorre del nodo coder', 'entra nella sub tower di coder', 'apri la sottotorre di coder',
      'entra nel nodo coder', 'enter the sub-tower of coder', 'enter the sub-tower of the coder node',
      'enter the coder sub-tower', 'enter the coder node', 'go into the coder node', 'entra in coder',
    ]) expect(at(text), text).toEqual(coder);
  });

  it('enters the writer node of ebook-studio, in both languages', () => {
    const writer = { kind: 'enter', node: 'drafting.writer' };
    for (const text of ['entra nel nodo writer', 'enter the writer node', 'enter the sub-tower of the writer node', 'entra nella sottotorre del nodo writer']) {
      expect(atBooks(text), text).toEqual(writer);
    }
    expect(atBooks('entra nella sottotorre di questo nodo')).toEqual({ kind: 'enter' });
  });

  it('still selects the node for "vai al nodo coder" and for "coder" alone', () => {
    expect(at('vai al nodo coder')).toEqual({ kind: 'node', tower: squad.id, key: 'specialists.coder' });
    expect(at('coder')).toEqual({ kind: 'node', tower: squad.id, key: 'specialists.coder' });
  });

  it('matches a misheard name', () => {
    expect(at('entra nel nodo koder')).toEqual({ kind: 'enter', node: 'specialists.coder' });
  });

  it('keeps the layer and the project phrases as they are', () => {
    expect(at('entra nel secondo livello')).toEqual({ kind: 'layer', index: 1 });
    expect(at('entra nel progetto dev squad')).toEqual({ kind: 'tower', id: squad.id });
  });

  it('does not read a question about entering a sub-tower as an enter', () => {
    expect(at('come entro nella sottotorre?')).not.toMatchObject({ kind: 'enter' });
  });

  it('is fixed with no node and not fixed with one', () => {
    expect(isFixed({ kind: 'enter' })).toBe(true);
    expect(isFixed({ kind: 'enter', node: 'specialists.coder' })).toBe(false);
  });

  describe('a tower whose node names clash', () => {
    let lib: Workspace;
    let main: ResolvedTower;
    let ties: ResolvedTower;
    beforeAll(async () => {
      const d = mkdtempSync(join(tmpdir(), 'flow-tower-enter-'));
      writeFileSync(join(d, 'sub.tower.yaml'), 'name: Sub\nlayers:\n  - id: s\n    title: S\n    nodes: [{ id: x, label: X }]\n');
      writeFileSync(join(d, 'main.tower.yaml'), 'name: Main\nlayers:\n  - id: l\n    title: L\n    nodes:\n'
        + '      - { id: entry, label: Entry point, tower: sub.tower.yaml }\n'
        + '      - { id: queue, label: Enter the queue }\n'
        + '      - { id: builder, label: Sub-tower builder, tower: sub.tower.yaml }\n');
      writeFileSync(join(d, 'ties.tower.yaml'), 'name: Ties\nlayers:\n  - id: l\n    title: L\n    nodes:\n'
        + '      - { id: a, label: Scout, tower: sub.tower.yaml }\n'
        + '      - { id: b, label: Scout }\n'
        + '      - { id: c, label: Ranger, tower: sub.tower.yaml }\n'
        + '      - { id: d, label: Ranger, tower: sub.tower.yaml }\n');
      lib = (await loadLibrary([join(d, 'sub.tower.yaml'), join(d, 'main.tower.yaml'), join(d, 'ties.tower.yaml')])).workspace;
      main = Object.values(lib.towers).find((t) => t.name === 'Main')!;
      ties = Object.values(lib.towers).find((t) => t.name === 'Ties')!;
    });
    const inMain = (text: string) => parseCommand(text, { ws: lib, tower: main });
    const inTies = (text: string) => parseCommand(text, { ws: lib, tower: ties });

    it('reaches each node by "vai al nodo" and enters it by "entra nel nodo"', () => {
      expect(inMain('vai al nodo entry point')).toEqual({ kind: 'node', tower: main.id, key: 'l.entry' });
      expect(inMain('vai al nodo enter the queue')).toEqual({ kind: 'node', tower: main.id, key: 'l.queue' });
      expect(inMain('vai al nodo sub tower builder')).toEqual({ kind: 'node', tower: main.id, key: 'l.builder' });
      expect(inMain('entra nel nodo entry point')).toEqual({ kind: 'enter', node: 'l.entry' });
      expect(inMain('entra nel nodo enter the queue')).toEqual({ kind: 'enter', node: 'l.queue' });
      expect(inMain('entra nel nodo sub tower builder')).toEqual({ kind: 'enter', node: 'l.builder' });
    });

    it('enters the sub-tower node of a tie, and offers a choice of two sub-tower nodes', () => {
      expect(inTies('entra nel nodo scout')).toEqual({ kind: 'enter', node: 'l.a' });
      expect(inTies('entra nel nodo ranger')).toEqual({
        kind: 'ambiguous',
        options: [
          { label: 'Ranger (L)', action: { kind: 'enter', node: 'l.c' } },
          { label: 'Ranger (L)', action: { kind: 'enter', node: 'l.d' } },
        ],
      });
    });
  });

  describe('a hyphenated single letter in a node name (#598)', () => {
    let lib: Workspace;
    let ebook: ResolvedTower;
    let hyphen: ResolvedTower;
    beforeAll(async () => {
      const d = mkdtempSync(join(tmpdir(), 'flow-tower-ebook-'));
      writeFileSync(join(d, 'sub.tower.yaml'), 'name: Sub\nlayers:\n  - id: s\n    title: S\n    nodes: [{ id: x, label: X }]\n');
      writeFileSync(join(d, 'ebook.tower.yaml'), 'name: Books\nlayers:\n  - id: l\n    title: L\n    nodes:\n'
        + '      - { id: e, label: Ebook, tower: sub.tower.yaml }\n'
        + '      - { id: p, label: Print }\n');
      writeFileSync(join(d, 'hyphen.tower.yaml'), 'name: Hyphen\nlayers:\n  - id: l\n    title: L\n    nodes:\n'
        + '      - { id: h, label: E-book, tower: sub.tower.yaml }\n'
        + '      - { id: m, label: Sub-tower }\n');
      lib = (await loadLibrary([join(d, 'sub.tower.yaml'), join(d, 'ebook.tower.yaml'), join(d, 'hyphen.tower.yaml')])).workspace;
      ebook = Object.values(lib.towers).find((t) => t.name === 'Books')!;
      hyphen = Object.values(lib.towers).find((t) => t.name === 'Hyphen')!;
    });
    const inEbook = (text: string) => parseCommand(text, { ws: lib, tower: ebook });
    const inHyphen = (text: string) => parseCommand(text, { ws: lib, tower: hyphen });

    it('joins a single letter to the hyphenated word, and keeps longer words split', () => {
      expect(norm('e-book')).toBe('ebook');
      expect(norm('E-mail')).toBe('email');
      expect(norm('x-ray')).toBe('xray');
      expect(norm('sub-tower')).toBe('sub tower');
    });

    it('reaches "Ebook" by "e-book" and "E-book" by "ebook"', () => {
      expect(inEbook('vai al nodo e-book')).toEqual({ kind: 'node', tower: ebook.id, key: 'l.e' });
      expect(inHyphen('vai al nodo ebook')).toEqual({ kind: 'node', tower: hyphen.id, key: 'l.h' });
    });

    it('enters the node named "e-book" with a sub-tower', () => {
      expect(inEbook('entra nella sottotorre del nodo e-book')).toEqual({ kind: 'enter', node: 'l.e' });
    });
  });

  describe('enter phrases that name a sub-tower or a node (#598)', () => {
    let lib: Workspace;
    let main: ResolvedTower;
    beforeAll(async () => {
      const d = mkdtempSync(join(tmpdir(), 'flow-tower-sub-'));
      writeFileSync(join(d, 'sub.tower.yaml'), 'name: Sub\nlayers:\n  - id: s\n    title: S\n    nodes: [{ id: x, label: X }]\n');
      writeFileSync(join(d, 'main.tower.yaml'), 'name: Main\nlayers:\n  - id: l\n    title: L\n    nodes:\n'
        + '      - { id: e, label: Ebook, tower: sub.tower.yaml }\n'
        + '      - { id: m, label: Map builder, tower: sub.tower.yaml }\n'
        + '      - { id: o, label: Library overview, tower: sub.tower.yaml }\n'
        + '      - { id: r, label: Librarian }\n');
      lib = (await loadLibrary([join(d, 'sub.tower.yaml'), join(d, 'main.tower.yaml')])).workspace;
      main = Object.values(lib.towers).find((t) => t.name === 'Main')!;
    });
    const inMain = (text: string) => parseCommand(text, { ws: lib, tower: main });

    it('enters the named node for every enter phrase, in both languages', () => {
      const ebook = { kind: 'enter', node: 'l.e' };
      for (const text of [
        'voglio entrare nel nodo ebook', 'i want to enter the ebook node', 'let\'s go into the ebook node',
        'voglio entrare nella sottotorre di ebook', 'portami nella sottotorre di ebook', 'mostrami la sottotorre di ebook',
        'take me into the sub-tower of ebook', 'show me the sub-tower of ebook',
      ]) expect(inMain(text), text).toEqual(ebook);
    });

    it('enters the named sub-tower before the map, overview and library shortcuts', () => {
      expect(inMain('entra nella sottotorre di map builder')).toEqual({ kind: 'enter', node: 'l.m' });
      expect(inMain('enter the sub-tower of map builder')).toEqual({ kind: 'enter', node: 'l.m' });
      expect(inMain('entra nella sottotorre di library overview')).toEqual({ kind: 'enter', node: 'l.o' });
      expect(inMain('entra nella libreria')).toEqual({ kind: 'library' });
    });

    it('enters the selected node when the phrase names no node', () => {
      for (const text of ['mostrami la sottotorre', 'entra dentro la sottotorre', 'entra nella torre di questo nodo', 'enter the tower of this node']) {
        expect(inMain(text), text).toEqual({ kind: 'enter' });
      }
    });

    it('still selects a node for "mostrami", "portami" and "apri", and does not enter it', () => {
      const ebook = { kind: 'node', tower: main.id, key: 'l.e' };
      for (const text of ['mostrami il nodo ebook', 'portami al nodo ebook', 'apri il nodo ebook']) {
        expect(inMain(text), text).toEqual(ebook);
      }
    });

    it('reads "fammi vedere", "vediamo" and "let me see" as "mostrami": they enter only for a sub-tower', () => {
      const ebook = { kind: 'enter', node: 'l.e' };
      for (const text of ['fammi vedere la sottotorre di ebook', 'vediamo la sottotorre di ebook', 'let me see the sub-tower of ebook']) {
        expect(inMain(text), text).toEqual(ebook);
      }
      for (const text of ['fammi vedere la sottotorre di questo nodo', 'vediamo la sottotorre di questo nodo', 'let me see the sub-tower of this node']) {
        expect(inMain(text), text).toEqual({ kind: 'enter' });
      }
      expect(inMain('fammi vedere il nodo ebook')).toEqual({ kind: 'node', tower: main.id, key: 'l.e' });
      expect(inMain('fammi vedere il primo livello')).toEqual({ kind: 'layer', index: 0 });
    });

    it('does not enter on a refusal or a question', () => {
      expect(inMain('non entrare nel nodo ebook')).not.toMatchObject({ kind: 'enter' });
      expect(inMain('come entro nella sottotorre di ebook?')).not.toMatchObject({ kind: 'enter' });
    });

    it('keeps the map, overview and library shortcuts', () => {
      expect(inMain('mostra la mappa')).toEqual({ kind: 'view', view: 'map' });
      expect(inMain('panoramica')).toEqual({ kind: 'overview' });
      expect(inMain('libreria')).toEqual({ kind: 'library' });
    });
  });

  it('enters the named node for a move verb followed by inside, in both languages', () => {
    const writer = { kind: 'enter', node: 'drafting.writer' };
    for (const text of [
      'portami dentro al writer', 'scendi dentro il writer', 'vai all\'interno del writer',
      'take me inside the writer', 'go down into the writer',
    ]) expect(atBooks(text), text).toEqual(writer);
  });

  it('enters the selected node for a move verb followed by inside and "this one" or "questo nodo"', () => {
    expect(atBooks('step inside this one')).toEqual({ kind: 'enter' });
    expect(atBooks('scendi dentro questo nodo')).toEqual({ kind: 'enter' });
  });

  it('selects the named node for a move verb without inside', () => {
    expect(atBooks('vai al writer')).toEqual({ kind: 'node', tower: studio.id, key: 'drafting.writer' });
    expect(atBooks('take me to the writer')).toEqual({ kind: 'node', tower: studio.id, key: 'drafting.writer' });
  });

  it('focuses the layer for "vai dentro il secondo livello", not a node', () => {
    expect(at('vai dentro il secondo livello')).toEqual({ kind: 'layer', index: 1 });
  });

  it('does not enter on a question that asks what is inside', () => {
    expect(atBooks('cosa c\'è dentro il writer?')).not.toMatchObject({ kind: 'enter' });
  });

  describe('a node named like a sub-tower (#598)', () => {
    let lib: Workspace;
    let main: ResolvedTower;
    beforeAll(async () => {
      const d = mkdtempSync(join(tmpdir(), 'flow-tower-named-'));
      writeFileSync(join(d, 'sub.tower.yaml'), 'name: Sub\nlayers:\n  - id: s\n    title: S\n    nodes: [{ id: x, label: X }]\n');
      writeFileSync(join(d, 'main.tower.yaml'), 'name: Main\nlayers:\n  - id: l\n    title: L\n    nodes:\n'
        + '      - { id: t, label: Sub-tower, tower: sub.tower.yaml }\n'
        + '      - { id: b, label: Sub-tower builder, tower: sub.tower.yaml }\n'
        + '      - { id: e, label: Ebook, tower: sub.tower.yaml }\n');
      lib = (await loadLibrary([join(d, 'sub.tower.yaml'), join(d, 'main.tower.yaml')])).workspace;
      main = Object.values(lib.towers).find((t) => t.name === 'Main')!;
    });
    const inMain = (text: string) => parseCommand(text, { ws: lib, tower: main });

    it('selects the node a show or go verb names, as on main', () => {
      expect(inMain('vai al sub tower')).toEqual({ kind: 'node', tower: main.id, key: 'l.t' });
      expect(inMain('mostrami sub tower builder')).toEqual({ kind: 'node', tower: main.id, key: 'l.b' });
      expect(inMain('apri sub tower builder')).toEqual({ kind: 'node', tower: main.id, key: 'l.b' });
    });

    it('still enters the selected sub-tower for a sub-tower phrase that names no node', () => {
      expect(inMain('mostrami la sottotorre')).toEqual({ kind: 'enter' });
      expect(inMain('apri la sottotorre di ebook')).toEqual({ kind: 'enter', node: 'l.e' });
    });
  });

  describe('open verbs over nodes named like a command (#598)', () => {
    let lib: Workspace;
    let main: ResolvedTower;
    beforeAll(async () => {
      const d = mkdtempSync(join(tmpdir(), 'flow-tower-open-'));
      writeFileSync(join(d, 'main.tower.yaml'), 'name: Main\nlayers:\n  - id: l\n    title: L\n    nodes:\n'
        + '      - { id: a, label: Source library }\n'
        + '      - { id: b, label: Library }\n'
        + '      - { id: c, label: Map }\n'
        + '      - { id: d, label: Research overview }\n'
        + '      - { id: e, label: Hub }\n'
        + '      - { id: f, label: Top }\n');
      lib = (await loadLibrary([join(d, 'main.tower.yaml')])).workspace;
      main = Object.values(lib.towers).find((t) => t.name === 'Main')!;
    });

    it('answers each command as on main, with the library closed and open', () => {
      const cases: [string, VoiceAction][] = [
        ['open the library', { kind: 'library' }],
        ['apri la libreria', { kind: 'library' }],
        ['show me the map', { kind: 'view', view: 'map' }],
        ['mostrami la mappa', { kind: 'view', view: 'map' }],
        ['show me the overview', { kind: 'overview' }],
        ['apri l\'hub', { kind: 'hub', tab: 'now' }],
        ['open the hub', { kind: 'hub', tab: 'now' }],
        ['go to the top', { kind: 'scroll', to: 'top' }],
        ['vai in fondo', { kind: 'scroll', to: 'bottom' }],
      ];
      for (const library of [false, true]) {
        for (const [text, action] of cases) {
          expect(parseCommand(text, { ws: lib, tower: main, library }), `${text} (library ${library})`).toEqual(action);
        }
      }
    });
  });
});
