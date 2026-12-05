import { describe, expect, it } from 'vitest';
import { DotSyntaxError, parse } from './parse.js';

function syntaxError(dot: string, options?: Parameters<typeof parse>[1]) {
  try {
    parse(dot, options);
  } catch (e) {
    return e as DotSyntaxError;
  }
  throw new Error(`parsed ${JSON.stringify(dot)}`);
}

// The contract of DotSyntaxError is `code` and `location`; the message and
// `cause` belong to the parser implementation and may change.
describe('DotSyntaxError', { tags: ['SM-1'] }, () => {
  it('says where a syntax error is', () => {
    const error = syntaxError('digraph {\n  a -> ;\n}');
    expect(error).toBeInstanceOf(DotSyntaxError);
    expect(error).toBeInstanceOf(SyntaxError);
    expect(error.code).toBe('TSG_ERR_DOT_SYNTAX');
    expect(error.location?.start).toMatchObject({ line: 2, column: 8 });
    expect(error.location).not.toHaveProperty('source');
  });

  it('says where a NUL character is', () => {
    expect(syntaxError('digraph {\n a\0 }').location).toStrictEqual({
      start: { offset: 12, line: 2, column: 3 },
      end: { offset: 13, line: 2, column: 4 },
    });
  });

  it('says where a wrong edge operator is', () => {
    expect(syntaxError('graph { a -> b }').location?.start).toMatchObject({
      line: 1,
      column: 11,
    });
  });

  // An unquoted ID is letters, digits, `_` and characters beyond ASCII, as
  // in the DOT language and Graphviz: `$` is a syntax error there.
  it.each([
    ['graph{a$}', 8],
    ['graph{$a}', 7],
    ['graph{a$b}', 8],
    ['graph{a[label=x$y]}', 16],
    ['graph{a -- b$}', 13],
    ['graph a$ {}', 8],
    ['graph{a:p$}', 10],
  ])('says where a `$` in an unquoted ID is: %j', (dot, column) => {
    const error = syntaxError(dot);
    expect(error.code).toBe('TSG_ERR_DOT_SYNTAX');
    expect(error.location?.start).toMatchObject({ line: 1, column });
  });

  it('reads `$` in a quoted ID', () => {
    expect(parse('"a$"', { as: 'Node' }).id).toMatchObject({
      value: 'a$',
      kind: 'quoted',
    });
  });

  it('has no location for an input over maxInputSize', () => {
    const error = syntaxError('digraph { a }', { maxInputSize: 4 });
    expect(error.code).toBe('TSG_ERR_DOT_SYNTAX');
    expect(error.location).toBeUndefined();
  });
});
