import { attr, defineSchema, modelOf, values } from '@ts-graphviz/common';
import { describe, expect, it } from 'vitest';
import { fromDot } from './from-dot.js';
import { withModelKit } from './model-factory.js';
import { toDot } from './to-dot.js';

const schema = defineSchema({
  types: { color: values.extend<'brand-blue'>() },
  graph: { hoge: attr<string>() },
  node: { 'data-id': attr<number>(), label: attr.override<number>() },
});

describe('a schema with the factories and fromDot', () => {
  it('writes the attributes of the schema as any other', () => {
    const { digraph } = withModelKit({ schema });
    const G = digraph('G', { hoge: 'x' }, (g) => {
      g.node('a', { 'data-id': 1, label: 2, color: 'brand-blue' });
    });
    expect(toDot(G)).toBe(
      [
        'digraph "G" {',
        '  hoge = "x";',
        '  "a" [',
        '    "data-id" = 1;',
        '    label = 2;',
        '    color = "brand-blue";',
        '  ];',
        '}',
      ].join('\n'),
    );
  });

  it('writes a graph attribute of the schema as an assignment, where it runs', () => {
    const { digraph } = withModelKit({ schema });
    const G = digraph('G', (g) => {
      g.hoge = 'x';
      g.node('a');
      g.hoge = 'y';
    });
    expect(toDot(G)).toBe(
      ['digraph "G" {', '  hoge = "x";', '  "a";', '  hoge = "y";', '}'].join(
        '\n',
      ),
    );
    const model = modelOf(G);
    expect(model.getAttribute('hoge')).toBe('y');
    expect(model.statements.map((s) => s.$$type)).toEqual([
      'AttributeAssignment',
      'Node',
      'AttributeAssignment',
    ]);
    expect(() => G.hoge).toThrow(
      expect.objectContaining({ code: 'TSG_ERR_WRITE_ONLY_PROPERTY' }),
    );
  });

  it('reads the assignments of a schema attribute from DOT, in place', () => {
    const g = fromDot('digraph { hoge=x; a; hoge=y }', {
      convert: { models: { schema } },
    });
    expect(g.getAttribute('hoge')).toBe('y');
    expect(g.statements.map((s) => s.$$type)).toEqual([
      'AttributeAssignment',
      'Node',
      'AttributeAssignment',
    ]);
    expect(toDot(g)).toBe(
      ['digraph {', '  hoge = "x";', '  "a";', '  hoge = "y";', '}'].join('\n'),
    );
  });

  it('reads DOT with the kit of the schema', () => {
    const G = fromDot('digraph { a [label=2] }', {
      convert: { models: { schema } },
      dsl: true,
    });
    G.node('b', { 'data-id': 3 });
    expect(
      modelOf(G)
        .getNodes()
        .map((n) => n.id),
    ).toEqual(['a', 'b']);
  });

  it('reads the arguments by position with the kit of a schema', () => {
    const { digraph, strict } = withModelKit({ schema });
    const G = strict.digraph('G', { hoge: 'x' });
    expect(modelOf(G).strict).toBe(true);
    expect(toDot(G)).toBe(
      ['strict digraph "G" {', '  hoge = "x";', '}'].join('\n'),
    );
    const call = digraph as (...args: unknown[]) => unknown;
    expect(() => call({ hoge: 'x' }, 'G')).toThrow(
      expect.objectContaining({ code: 'TSG_ERR_INVALID_ARGUMENTS' }),
    );
    expect(() =>
      digraph((g) => {
        (g.node as (...args: unknown[]) => unknown)({ 'data-id': 1 }, 'a');
      }),
    ).toThrow(expect.objectContaining({ code: 'TSG_ERR_INVALID_ARGUMENTS' }));
  });

  it('throws for a schema it does not take', () => {
    expect(() => withModelKit({ schema: { nodes: {} } as never })).toThrow(
      expect.objectContaining({ code: 'TSG_ERR_INVALID_SCHEMA' }),
    );
  });
});
