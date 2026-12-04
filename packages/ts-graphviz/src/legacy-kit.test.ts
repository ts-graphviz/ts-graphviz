import { modelOf } from '@ts-graphviz/common';
import { beforeEach, describe, expect, test, vi } from 'vitest';

// Which kits are those of `ts-graphviz/legacy` is state of the module, so
// each test loads the modules anew: none sees the calls of another.
beforeEach(() => {
  vi.resetModules();
});

async function load() {
  const main = await import('./ts-graphviz.js');
  const legacy = await import('./legacy.js');
  const core = await import('@ts-graphviz/core');
  return { main, legacy, core };
}

const source = 'digraph { a [color=red]; b; a [shape=box] }';

// v4: a node declared again is a statement of its own.
const v4 = `digraph {
  "a" [
    color = "red";
  ];
  "b";
  "a" [
    shape = "box";
  ];
}`;

// 3.x: it adds to the first one with the id.
const v3 = `digraph {
  "a" [
    color = "red";
    shape = "box";
  ];
  "b";
}`;

type Main = Awaited<ReturnType<typeof load>>['main'];

/** What `ts-graphviz` gives for a node declared again, read and built. */
function ofMain(main: Main) {
  const G = main.digraph((g) => {
    g.node('a', { color: 'red' });
    g.node('b');
    g.node('a', { shape: 'box' });
  });
  const read = main.fromDot(source, { dsl: true });
  read.node('a', { style: 'bold' });
  return {
    read: main.toDot(main.fromDot(source)),
    built: main.toDot(G),
    nodes: modelOf(G).getNodes().length,
    readDsl: modelOf(read).getNodes().length,
  };
}

describe('the default classes given to ts-graphviz/legacy', () => {
  test.each([
    'fromDot',
    'fromDot with dsl',
    'fromDotAll',
    'withModelKit',
  ] as const)('%s leaves ts-graphviz as it was', async (call) => {
    const { main, legacy } = await load();
    const { Digraph, Graph, Subgraph } = main;
    const models = { Digraph, Graph, Subgraph };
    const before = ofMain(main);

    if (call === 'fromDot') {
      legacy.fromDot('digraph {}', { convert: { models } });
    } else if (call === 'fromDot with dsl') {
      legacy.fromDot('digraph {}', { dsl: true, convert: { models } });
    } else if (call === 'fromDotAll') {
      legacy.fromDotAll('digraph {}', { convert: { models } });
    } else {
      legacy.withModelKit(models).digraph();
    }

    expect(ofMain(main)).toEqual(before);
    expect(ofMain(main)).toEqual({
      read: v4,
      built: v4,
      nodes: 3,
      readDsl: 4,
    });
    // The DSL of a model the default kit made, taken after the call.
    const G = new Digraph();
    const g = main.dsl(G);
    g.node('a');
    g.node('a');
    expect(G.getNodes()).toHaveLength(2);
  });

  test('that call still reads and builds as 3.x did', async () => {
    const { main, legacy } = await load();
    const { Digraph, Graph, Subgraph } = main;
    const models = { Digraph, Graph, Subgraph };

    const G = legacy.fromDot(source, { convert: { models } });
    expect(G).toBeInstanceOf(Digraph);
    expect(main.toDot(G)).toBe(v3);

    const read = legacy.fromDot(source, { dsl: true, convert: { models } });
    read.node('a', { style: 'bold' });
    expect(modelOf(read).getNodes()).toHaveLength(2);

    const [all] = legacy.fromDotAll(source, { convert: { models } });
    expect(main.toDot(all as object as typeof G)).toBe(v3);

    const built = legacy.withModelKit(models).digraph((g) => {
      g.node('a', { color: 'red' });
      g.node('b');
      g.node('a', { shape: 'box' });
    });
    expect(modelOf(built)).toBeInstanceOf(Digraph);
    expect(main.toDot(built)).toBe(v3);
    // The same model seen through `ts-graphviz` is v4's.
    const again = main.dsl(modelOf(built));
    again.node('a');
    expect(modelOf(built).getNodes()).toHaveLength(3);
  });
});

describe('the other kits', () => {
  test('classes extending the legacy ones are a kit of ts-graphviz/legacy', async () => {
    const { main, legacy, core } = await load();
    class MyDigraph extends core.LegacyDigraph {}
    const models = { Digraph: MyDigraph };

    const G = legacy.fromDot(source, { convert: { models } });
    expect(G).toBeInstanceOf(MyDigraph);
    expect(main.toDot(G)).toBe(v3);
    const built = legacy.withModelKit(models).digraph((g) => {
      g.node('a');
      g.node('a');
    });
    expect(modelOf(built).getNodes()).toHaveLength(1);

    // In `ts-graphviz` the same classes replace the first node, as before.
    const H = main.fromDot(source, { convert: { models } });
    expect(H).toBeInstanceOf(MyDigraph);
    expect(H.getNodes().map((n) => n.attributes.values)).toEqual([
      [['shape', 'box']],
      [],
    ]);
  });

  test('legacyModels given to ts-graphviz replace the first node', async () => {
    const { main, legacy, core } = await load();
    legacy.fromDot('digraph {}');
    const G = main.fromDot(source, {
      convert: { models: core.legacyModels },
    });
    expect(G).toBeInstanceOf(core.LegacyDigraph);
    expect(G.getNodes().map((n) => [n.id, n.attributes.values])).toEqual([
      ['a', [['shape', 'box']]],
      ['b', []],
    ]);
    const built = main.withModelKit(core.legacyModels).digraph((g) => {
      g.node('a');
      g.node('a');
    });
    expect(modelOf(built).getNodes()).toHaveLength(1);
  });
});
