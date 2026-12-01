import { describe, expect, expectTypeOf, it } from 'vitest';
import { createCommandArgs, escapeValue } from './create-command-args.js';
import type { Options } from './types.js';

describe('createCommandArgs', () => {
  it('generates expected Graphviz arguments for neato layout with all options', () => {
    const options: Options = {
      suppressWarnings: true,
      format: 'svg',
      attributes: {
        graph: <any>{
          foo: 'bar',
        },
        node: <any>{
          baz: 'qux',
        },
        edge: <any>{
          quux: 'quuz',
        },
      },
      library: ['lib1', 'lib2'],
      y: true,
      scale: 1.5,
      layout: 'neato',
      reduce: true,
      noop: 10,
    };

    expect(Array.from(createCommandArgs(options))).toMatchInlineSnapshot(`
      [
        "-q",
        "-Tsvg",
        "-Gfoo=bar",
        "-Nbaz=qux",
        "-Equux=quuz",
        "-s1.5",
        "-llib1",
        "-llib2",
        "-y",
        "-Kneato",
        "-x",
        "-n10",
      ]
    `);
  });

  it('generates expected Graphviz arguments for fdp layout with all options', () => {
    const options: Options = {
      suppressWarnings: false,
      format: 'png',
      attributes: {
        graph: <any>{
          foo: 'bar',
        },
        node: <any>{
          baz: 'qux',
        },
        edge: <any>{
          quux: 'quuz',
        },
      },
      library: ['lib1'],
      y: false,
      scale: 2,
      layout: 'fdp',
      grid: true,
      oldAttractive: true,
      iterations: 5,
      unscaledFactor: 0.5,
      overlapExpansionFactor: 10,
      temperature: 3,
    };
    expect(Array.from(createCommandArgs(options))).toMatchInlineSnapshot(`
      [
        "-Tpng",
        "-Gfoo=bar",
        "-Nbaz=qux",
        "-Equux=quuz",
        "-s2",
        "-llib1",
        "-Kfdp",
        "-LO",
        "-Ln5",
        "-LU0.5",
        "-LC10",
        "-LT3",
      ]
    `);
  });
});

describe('escapeValue', () => {
  it('properly escapes various attribute values', () => {
    expect(escapeValue('foo bar')).toEqual('="foo bar"');
    expect(escapeValue('foo')).toEqual('=foo');
    expect(escapeValue(true)).toEqual('');
    expect(escapeValue(false)).toEqual('=false');
    expect(escapeValue(10)).toEqual('=10');
  });

  it('handles special characters and whitespace variants', () => {
    expect(escapeValue('hello\tworld')).toEqual('="hello\tworld"');
    expect(escapeValue('line1\nline2')).toEqual('="line1\nline2"');
    expect(escapeValue('a+b=c&d')).toEqual('=a+b=c&d');
    expect(escapeValue('quoted"value')).toEqual('=quoted"value');
    expect(escapeValue('  leading-and-trailing  ')).toEqual(
      '="  leading-and-trailing  "',
    );
  });

  it('handles boundary values and empty strings', () => {
    expect(escapeValue('')).toEqual('=');
    expect(escapeValue(0)).toEqual('=0');
    expect(escapeValue(-1)).toEqual('=-1');
    expect(escapeValue(1.5)).toEqual('=1.5');
    expect(escapeValue(null as unknown as string)).toEqual('=null');
    expect(escapeValue(undefined as unknown as string)).toEqual('=undefined');
  });

  it('handles very long attribute values', () => {
    const longNoSpace = 'a'.repeat(10_000);
    expect(escapeValue(longNoSpace)).toEqual(`=${longNoSpace}`);

    const longWithSpace = `${'a'.repeat(5_000)} ${'b'.repeat(5_000)}`;
    expect(escapeValue(longWithSpace)).toEqual(`="${longWithSpace}"`);
  });

  it('supports manual generator iteration on createCommandArgs', () => {
    const gen = createCommandArgs({
      attributes: {
        graph: { label: 'my graph' },
        node: { shape: 'box' },
      },
    });
    const yielded: string[] = [];
    for (let step = gen.next(); !step.done; step = gen.next()) {
      yielded.push(step.value);
    }
    expect(yielded).toContain('-Glabel="my graph"');
    expect(yielded).toContain('-Nshape=box');
  });
});

describe('createCommandArgs type', () => {
  it('return type is Generator<string>', () => {
    expectTypeOf<typeof createCommandArgs>().returns.toEqualTypeOf<
      Generator<string>
    >();
  });
});
