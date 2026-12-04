import { describe, expect, it } from 'vitest';
import { createCommandArgs, escapeValue } from './create-command-args.js';

describe('escapeValue', { tags: ['SM-4'] }, () => {
  it('writes the value verbatim: argv needs no quoting', () => {
    expect(escapeValue('a b')).toBe('=a b');
    expect(escapeValue('say "hi"')).toBe('=say "hi"');
    expect(escapeValue('back\\slash')).toBe('=back\\slash');
    expect(escapeValue(1.5)).toBe('=1.5');
    expect(escapeValue(false)).toBe('=false');
    expect(escapeValue(true)).toBe('');
  });

  it('is used for graph, node and edge attributes', () => {
    const args = [
      ...createCommandArgs({
        attributes: {
          graph: { label: 'a b' },
          node: { shape: 'box' },
          edge: { label: 'say "hi"' },
        },
      }),
    ];
    expect(args).toContain('-Glabel=a b');
    expect(args).toContain('-Nshape=box');
    expect(args).toContain('-Elabel=say "hi"');
  });

  it('keeps tabs, line breaks, quotes and surrounding spaces as they are', () => {
    expect(escapeValue('hello\tworld')).toBe('=hello\tworld');
    expect(escapeValue('line1\nline2')).toBe('=line1\nline2');
    expect(escapeValue('a+b=c&d')).toBe('=a+b=c&d');
    expect(escapeValue('quoted"value')).toBe('=quoted"value');
    expect(escapeValue('  leading-and-trailing  ')).toBe(
      '=  leading-and-trailing  ',
    );
  });

  it('handles boundary values and empty strings', () => {
    expect(escapeValue('')).toBe('=');
    expect(escapeValue(0)).toBe('=0');
    expect(escapeValue(-1)).toBe('=-1');
    expect(escapeValue(1.5)).toBe('=1.5');
    expect(escapeValue(null as unknown as string)).toBe('=null');
    expect(escapeValue(undefined as unknown as string)).toBe('=undefined');
  });

  it('handles very long attribute values', () => {
    const longNoSpace = 'a'.repeat(10_000);
    expect(escapeValue(longNoSpace)).toBe(`=${longNoSpace}`);

    const longWithSpace = `${'a'.repeat(5_000)} ${'b'.repeat(5_000)}`;
    expect(escapeValue(longWithSpace)).toBe(`=${longWithSpace}`);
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
    expect(yielded).toContain('-Glabel=my graph');
    expect(yielded).toContain('-Nshape=box');
  });
});

describe('fdp -L flags', () => {
  it('emits nothing for the Graphviz defaults (grid on, old attractive off)', () => {
    const args = [...createCommandArgs({ layout: 'fdp' })];
    expect(args.filter((a) => a.startsWith('-L'))).toStrictEqual([]);
  });

  it('turns the grid off with -Lg and the old attractive force on with -LO', () => {
    expect([...createCommandArgs({ layout: 'fdp', grid: false })]).toContain(
      '-Lg',
    );
    expect([
      ...createCommandArgs({ layout: 'fdp', oldAttractive: true }),
    ]).toContain('-LO');
    const both = [
      ...createCommandArgs({ layout: 'fdp', grid: false, oldAttractive: true }),
    ];
    expect(both).toContain('-Lg');
    expect(both).toContain('-LO');
    expect([
      ...createCommandArgs({ layout: 'fdp', grid: true, oldAttractive: false }),
    ]).not.toContainEqual(expect.stringMatching(/^-L[gO]*$/));
  });
});
