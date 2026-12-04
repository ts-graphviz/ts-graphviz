import { attr, defineSchema, values } from '@ts-graphviz/common';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { attributeArgs } from './create-command-args.js';
import { type AnyOptions, ownAdapterOptions } from './options.js';
import { sourceToRender } from './source.js';

const dot = 'digraph { a }';
const reject = (attributes: Parameters<typeof attributeArgs>[0]) =>
  expect(() => sourceToRender(dot, { attributes })).toThrow(
    expect.objectContaining({
      name: 'SecurityError',
      code: 'TSG_ERR_UNSAFE_DOT',
    }),
  );

describe('attributes passed as arguments', { tags: ['SM-4'] }, () => {
  it('rejects a line break in an argument, also after a backslash', () => {
    // A backslash before a line break is a line continuation in a DOT
    // string, so the line break never reached the check before.
    reject({ graph: { label: 'a\\\nb' } });
    reject({ node: { label: 'a\\\r\nb' } });
    reject({ edge: { label: 'a\nb' } });
    reject({ graph: { 'label\\\nx': 'y' } as never });
  });

  it('rejects a backslash that the DOT copy would read as an escape', () => {
    reject({ graph: { label: 'abc\\' } });
    reject({ graph: { label: 'a\\"b' } });
    reject({ graph: { 'label\\': 'x' } as never });
  });

  it('accepts what has no line break', () => {
    expect(() =>
      sourceToRender(dot, {
        attributes: {
          graph: { label: 'a \\l "b" \\=c', center: true },
          node: { shape: 'box' },
          edge: { color: 'red' },
        },
      }),
    ).not.toThrow();
  });

  it('checks every argument through a copy that parses', () => {
    // Keys and values made of the characters that matter to a DOT string:
    // whatever they are, the check accepts them or rejects them as unsafe,
    // never because its own DOT copy does not parse. Measured over 3 seeds
    // × 500: 55% hold a backslash, 71% are accepted, the rest are rejected
    // for a backslash the copy cannot hold.
    const text = fc.string({
      unit: fc.oneof(
        { weight: 6, arbitrary: fc.constantFrom('a', ' ', '"', '=', 'l') },
        { weight: 1, arbitrary: fc.constant('\\') },
      ),
      maxLength: 8,
    });
    const key = fc.oneof(
      { weight: 3, arbitrary: fc.constant('label') },
      { weight: 1, arbitrary: text },
    );
    fc.assert(
      fc.property(
        fc.dictionary(key, text, { minKeys: 1, maxKeys: 2 }),
        (graph) => {
          try {
            sourceToRender(dot, { attributes: { graph } as never });
          } catch (e) {
            expect(e).toMatchObject({ name: 'SecurityError' });
          }
        },
      ),
      { numRuns: 500 },
    );
  });
});

describe('a custom format while sanitize is on', { tags: ['SM-4'] }, () => {
  it('is refused unless the name before ":" is a checked format', () => {
    expect(() => sourceToRender(dot, { format: 'mp4' })).toThrow(
      expect.objectContaining({ code: 'TSG_ERR_UNSAFE_DOT' }),
    );
    expect(sourceToRender(dot, { format: 'png:cairo' })).toBe(
      sourceToRender(dot, { format: 'png' }),
    );
    expect(sourceToRender(dot, { format: 'mp4', sanitize: false })).toBe(dot);
  });

  it('is checked with the schema option only, not one in the sanitize options', () => {
    const own = defineSchema({ node: { tier: attr<string>() } });
    const dot = 'digraph { a [tier=core] }';
    const strict = { policy: 'strict' as const };
    expect(
      sourceToRender(dot, { schema: own, sanitize: strict, format: 'svg' }),
    ).toContain('tier');
    // Without a schema in the sanitize options: as before.
    expect(() =>
      sourceToRender(dot, { sanitize: strict, format: 'svg' }),
    ).toThrow(expect.objectContaining({ code: 'TSG_ERR_UNSAFE_DOT' }));
    // A schema in the sanitize options is not read.
    const withSchema = (schema: unknown) =>
      ({ ...strict, schema }) as typeof strict;
    expect(
      sourceToRender(dot, {
        schema: own,
        sanitize: withSchema(defineSchema({})),
        format: 'svg',
      }),
    ).toContain('tier');
    expect(() =>
      sourceToRender(dot, { sanitize: withSchema(own), format: 'svg' }),
    ).toThrow(expect.objectContaining({ code: 'TSG_ERR_UNSAFE_DOT' }));
  });

  it('checks the attribute arguments of a schema by their kind', () => {
    const schema = defineSchema({ node: { tier: attr<string>() } });
    const strict = { policy: 'strict' as const };
    expect(() =>
      sourceToRender(dot, {
        schema,
        sanitize: strict,
        format: 'svg',
        attributes: { node: { tier: 'x' } },
      } as never),
    ).not.toThrow();
    expect(() =>
      sourceToRender(dot, {
        schema,
        sanitize: strict,
        format: 'svg',
        attributes: { graph: { tier: 'x' } },
      } as never),
    ).toThrow(expect.objectContaining({ code: 'TSG_ERR_UNSAFE_DOT' }));
  });

  it('checks every attribute argument of a schema by its own kind', () => {
    const schema = defineSchema({
      graph: { hoge: attr<string>() },
      edge: { weight2: attr<number>() },
    });
    const render = (attributes: unknown) =>
      sourceToRender(dot, {
        schema,
        sanitize: { policy: 'strict' },
        format: 'svg',
        attributes,
      } as never);
    expect(() =>
      render({ graph: { hoge: 'x' }, edge: { weight2: 1 } }),
    ).not.toThrow();
    for (const attributes of [
      { node: { hoge: 'x' } },
      { node: { weight2: 1 } },
      { graph: { weight2: 1 } },
      { edge: { hoge: 'x' } },
    ]) {
      expect(() => render(attributes)).toThrow(
        expect.objectContaining({ code: 'TSG_ERR_UNSAFE_DOT' }),
      );
    }
  });

  it('of a schema, is checked by sanitize as the adapter reads it', () => {
    const listed = (format: string) =>
      sourceToRender(
        dot,
        ownAdapterOptions({
          schema: defineSchema({ types: { format: values.extend(format) } }),
          format,
        } as unknown as AnyOptions),
      );
    expect(listed('png:cairo')).toBe(sourceToRender(dot, { format: 'png' }));
    expect(() => listed('mp4')).toThrow(
      expect.objectContaining({ code: 'TSG_ERR_UNSAFE_DOT' }),
    );
  });
});
