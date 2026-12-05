import { escString, htmlLike, isEscString } from '@ts-graphviz/common';
import { Digraph, defaultModelKit } from '@ts-graphviz/core';
import { fromDot, toDot } from 'ts-graphviz';
import { describe, expect, it } from 'vitest';

/** The value of node `a`'s attribute `key` in DOT read back after a print. */
const readBack = (dot: string, key: string) => {
  const once = fromDot(dot);
  const twice = fromDot(toDot(once));
  return [once, twice].map((g) =>
    g.getNodes('a')[0]?.getAttribute(key as never),
  ) as [unknown, unknown];
};

// Graphviz gives a line break in these the meaning of `\n`.
const BREAKING = [
  'label',
  'xlabel',
  'tooltip',
  'edgetooltip',
  'headtooltip',
  'labeltooltip',
  'tailtooltip',
];
// Graphviz reads `\n` in these as two characters, not a line break, so a
// line break cannot be written as `\n`; in a URL, written as it is, it would
// start a new line of an image map (an `imap` directive).
const LINKS = [
  'URL',
  'href',
  'edgeURL',
  'edgehref',
  'headURL',
  'headhref',
  'labelURL',
  'labelhref',
  'tailURL',
  'tailhref',
  'id',
  'target',
  'edgetarget',
  'headtarget',
  'labeltarget',
  'tailtarget',
];

describe('a line break in an escString', { tags: ['SM-3'] }, () => {
  it.each(BREAKING)(
    'in %s reads as `\\n`, so the model reads back the same',
    (key) => {
      const [once, twice] = readBack(`digraph { a [${key}="x\n\\N"] }`, key);
      expect(once).toStrictEqual(escString('x\\n\\N'));
      expect(twice).toStrictEqual(once);
    },
  );

  it.each(LINKS)(
    'in %s keeps `\\n` as Graphviz does: two characters',
    (key) => {
      const [once, twice] = readBack(`digraph { a [${key}="x\\ny"] }`, key);
      expect(once).toStrictEqual(escString('x\\ny'));
      expect(twice).toStrictEqual(once);
      expect(toDot(fromDot(`digraph { a [${key}="x\\ny"] }`))).toContain(
        `${key} = "x\\ny";`,
      );
    },
  );

  describe.each(LINKS)('in %s is rejected', (key) => {
    const rejected = expect.objectContaining({
      name: 'RangeError',
      code: 'TSG_ERR_INVALID_ATTRIBUTE_VALUE',
    });

    it.each(['\n', '\r'])('when DOT is read (%j)', (lineBreak) => {
      expect(() =>
        fromDot(`digraph { a [${key}="http://a/${lineBreak}default x"] }`),
      ).toThrow(rejected);
      expect(() => fromDot(`digraph { ${key}="a${lineBreak}\\N" }`)).toThrow(
        rejected,
      );
    });

    it.each([
      ['a string', 'a\nb'],
      ['an escString', escString('a\r\\N')],
      ['an HTML-like value', htmlLike('a\nb')],
    ])('when %s is set', (_, value) => {
      expect(() =>
        defaultModelKit.createNode('a', { [key]: value } as never),
      ).toThrow(rejected);
      const g = new Digraph();
      expect(() => g.setAttribute(key as never, value as never)).toThrow(
        rejected,
      );
      const edge = defaultModelKit.createEdge(['a', 'b']);
      expect(() => edge.setAttribute(key as never, value as never)).toThrow(
        rejected,
      );
    });
  });

  it.each(LINKS)(
    'in %s is rejected when a model built by hand is written',
    (key) => {
      const rejected = expect.objectContaining({
        name: 'RangeError',
        code: 'TSG_ERR_INVALID_ATTRIBUTE_VALUE',
      });
      for (const value of ['a\nb', escString('a\r\\N'), htmlLike('a\nb')]) {
        const node = {
          $$type: 'Node' as const,
          id: 'a',
          attributes: { values: [[key, value]] as const },
        };
        expect(() => toDot(node as never)).toThrow(rejected);
      }
      const assignment = { $$type: 'AttributeAssignment', key, value: 'a\nb' };
      expect(() => toDot(assignment as never)).toThrow(rejected);
    },
  );

  it.each(LINKS)(
    'in %s is rejected in a value that is written as its text',
    (key) => {
      const rejected = expect.objectContaining({
        name: 'RangeError',
        code: 'TSG_ERR_INVALID_ATTRIBUTE_VALUE',
      });
      // Untyped JavaScript or parsed JSON can give an array or an object,
      // which is written as its text.
      for (const value of [['a\nb'], { toString: () => 'a\rb' }]) {
        expect(() =>
          defaultModelKit.createNode('a', { [key]: value } as never),
        ).toThrow(rejected);
        const node = {
          $$type: 'Node' as const,
          id: 'a',
          attributes: { values: [[key, value]] as const },
        };
        expect(() => toDot(node as never)).toThrow(rejected);
      }
      // An array changed after it was set is checked as it is written.
      const value = ['a'];
      const node = defaultModelKit.createNode('a', { [key]: value } as never);
      value.push('b\nc');
      expect(() => toDot(node)).toThrow(rejected);
      // The text is read once, so the text checked is the text written.
      let reads = 0;
      const shifting = {
        toString: () => (reads++ === 0 ? 'a' : 'a\nb'),
      };
      const handMade = {
        $$type: 'Node' as const,
        id: 'a',
        attributes: { values: [[key, shifting]] as const },
      };
      expect(toDot(handMade as never)).toContain(`${key} = "a";`);
      // Text without a line break, and a literal backslash-n, are kept.
      for (const [ok, text] of [
        [['a', 'b'], '"a,b"'],
        [{ toString: () => 'a\\nb' }, '"a\\\\nb"'],
      ] as const) {
        const kept = defaultModelKit.createNode('a', { [key]: ok } as never);
        expect(toDot(kept)).toContain(`${key} = ${text}`);
      }
    },
  );

  it('elsewhere is still written as its escape sequence', () => {
    const g = fromDot('digraph { a [comment="x\ny\\N"] }');
    const value = g.getNodes('a')[0]?.getAttribute('comment');
    expect(isEscString(value)).toBe(true);
    expect(toDot(g)).toContain('comment = "x\\ny\\N";');
  });
});
