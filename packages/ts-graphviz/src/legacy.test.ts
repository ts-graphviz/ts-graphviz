import { modelOf } from '@ts-graphviz/common';
import {
  Digraph,
  LegacyDigraph,
  LegacyGraph,
  LegacySubgraph,
  Node,
} from '@ts-graphviz/core';
import { describe, expect, test } from 'vitest';
import * as legacy from './legacy.js';
import * as main from './ts-graphviz.js';
import type { ModelFactory } from './types.js';

const source = 'digraph { node [color=red]; a; node [color=blue]; b; }';

// One set of defaults, written first: the last value wins, as in 3.x.
const expected = `digraph {
  node [
    color = "blue";
  ];
  "a";
  "b";
}`;

describe('the factories', () => {
  test('merge default attribute statements into one set', () => {
    const G = legacy.digraph((g) => {
      g.node({ color: 'red' });
      g.node('a');
      g.node({ color: 'blue' });
      g.node('b');
    });
    expect(modelOf(G)).toBeInstanceOf(LegacyDigraph);
    expect(legacy.toDot(G)).toBe(legacy.toDot(legacy.fromDot(source)));
  });

  test('graph, strict and subgraphs use the legacy classes', () => {
    expect(modelOf(legacy.graph())).toBeInstanceOf(LegacyGraph);
    const S = legacy.strict.digraph();
    expect(modelOf(S)).toBeInstanceOf(LegacyDigraph);
    expect(modelOf(S).strict).toBe(true);
    expect(modelOf(legacy.strict.graph())).toBeInstanceOf(LegacyGraph);
    expect(modelOf(S.subgraph('s'))).toBeInstanceOf(LegacySubgraph);
  });

  test('withModelKit keeps the legacy classes it is not given', () => {
    class MyNode extends Node {}
    const { digraph } = legacy.withModelKit({ Node: MyNode });
    const G = digraph((g) => {
      g.node('a');
    });
    expect(modelOf(G)).toBeInstanceOf(LegacyDigraph);
    expect(modelOf(modelOf(G).getNodes('a')[0] as object)).toBeInstanceOf(
      MyNode,
    );
    // A class it is given takes the place of the legacy one; undefined
    // does not.
    expect(
      modelOf(legacy.withModelKit({ Digraph }).digraph()),
    ).not.toBeInstanceOf(LegacyDigraph);
    expect(
      modelOf(legacy.withModelKit({ Digraph: undefined }).digraph()),
    ).toBeInstanceOf(LegacyDigraph);
  });

  test('withModelKit gives the schema to the kit, which checks it', () => {
    expect(() =>
      legacy.withModelKit({ schema: { nodes: {} } as never }),
    ).toThrow(expect.objectContaining({ code: 'TSG_ERR_INVALID_SCHEMA' }));
  });
});

describe('a node or a subgraph declared again', () => {
  test('is added to the first one by the factories, in subgraphs too', () => {
    const factories: ModelFactory[] = [
      legacy.withModelKit({ Node: class extends Node {} }).digraph,
      legacy.strict.graph,
    ];
    for (const factory of factories) {
      const G = factory();
      const s = G.subgraph('s');
      const a = s.node('a', { color: 'red' });
      s.node('a', { shape: 'box' });
      expect(G.subgraph('s')).toBe(s);
      expect(modelOf(G).getSubgraphs()).toHaveLength(1);
      expect(modelOf(s).getNodes()).toEqual([modelOf(a)]);
      expect(modelOf(a).attributes.values).toEqual([
        ['color', 'red'],
        ['shape', 'box'],
      ]);
    }
  });

  test('is added to the first one by fromDotAll, with dsl: true too', () => {
    const dot = 'digraph { a [color=red]; a [shape=box] } graph { b; b }';
    for (const dsl of [false, true]) {
      const [G, H] = legacy.fromDotAll(dot, { dsl }).map((g) => modelOf(g));
      expect(G?.getNodes()).toHaveLength(1);
      expect(G?.getNodes()[0]?.attributes.values).toEqual([
        ['color', 'red'],
        ['shape', 'box'],
      ]);
      expect(H?.getNodes()).toHaveLength(1);
    }
  });
});

describe('fromDot and fromDotAll', () => {
  test('read into the legacy classes', () => {
    const G = legacy.fromDot(source);
    expect(G).toBeInstanceOf(LegacyDigraph);
    expect(legacy.toDot(G)).toBe(expected);
    const [first, second] = legacy.fromDotAll(`${source} graph {}`);
    expect(first).toBeInstanceOf(LegacyDigraph);
    expect(second).toBeInstanceOf(LegacyGraph);
  });

  test('take the other options and classes as they are given', () => {
    class MyNode extends Node {}
    const node = legacy.fromDot('a [label=x]', {
      parse: { as: 'Node' },
      convert: { models: { Node: MyNode } },
    });
    expect(node).toBeInstanceOf(MyNode);
    const G = legacy.fromDot(source, { convert: { models: { Digraph } } });
    expect(G).not.toBeInstanceOf(LegacyDigraph);
  });

  test('keep the legacy class for a kind given undefined', () => {
    const G = legacy.fromDot(source, {
      convert: { models: { Digraph: undefined } },
    });
    expect(G).toBeInstanceOf(LegacyDigraph);
  });

  test('pass the parse options on', () => {
    expect(() =>
      legacy.fromDot(source, { parse: { maxInputSize: 8 } }),
    ).toThrow(expect.objectContaining({ limit: 'maxInputSize' }));
    expect(() =>
      legacy.fromDotAll(source, { parse: { maxInputSize: 8 } }),
    ).toThrow(expect.objectContaining({ limit: 'maxInputSize' }));
  });

  test('ignore inherited options and classes', () => {
    const options = Object.create({ convert: { models: { Digraph } } });
    expect(legacy.fromDot(source, options)).toBeInstanceOf(LegacyDigraph);
    const convert = Object.create({ models: { Digraph } });
    expect(legacy.fromDot(source, { convert })).toBeInstanceOf(LegacyDigraph);
    const models = Object.create({ Digraph });
    expect(
      legacy.fromDotAll(source, { convert: { models } })[0],
    ).toBeInstanceOf(LegacyDigraph);
    expect(modelOf(legacy.withModelKit(models).digraph())).toBeInstanceOf(
      LegacyDigraph,
    );
  });
});

test('everything else is that of ts-graphviz', () => {
  const own = new Set([
    'digraph',
    'graph',
    'strict',
    'withModelKit',
    'fromDot',
    'fromDotAll',
  ]);
  const exports = new Map<string, unknown>(Object.entries(legacy));
  expect([...exports.keys()].sort()).toEqual(Object.keys(main).sort());
  for (const [name, value] of Object.entries(main)) {
    if (own.has(name)) expect(exports.get(name), name).not.toBe(value);
    else expect(exports.get(name), name).toBe(value);
  }
  // ts-graphviz itself keeps each default attribute statement in its place.
  expect(main.toDot(main.fromDot(source))).not.toBe(expected);
  expect(main.toDot(main.fromDot(source))).toContain('color = "red"');
});
